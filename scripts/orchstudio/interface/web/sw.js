/* eslint-disable no-restricted-globals */
/** App-shell service worker. Shell URLs and cache id are injected at build time. */
const CACHE_ID = "orch-studio-shell-bfb3dcdc8d3515ab";
const SHELL_URLS = ["/index.html","/assets/app.js","/assets/app.css","/icon.svg","/icon-192.png","/icon-512.png","/icon-maskable-512.png","/apple-touch-icon.png","/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_ID)
      .then((cache) => cache.addAll(SHELL_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith("orch-studio-shell-") && k !== CACHE_ID).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api")) return;

  const networkFirst = (req) =>
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_ID).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req));

  const cacheFirst = (req) => caches.match(req).then((hit) => hit || networkFirst(req));

  const isShellHtml = url.pathname === "/index.html" || request.mode === "navigate";
  if (isShellHtml) {
    event.respondWith(networkFirst(request));
    return;
  }

  const isShell = SHELL_URLS.includes(url.pathname);
  if (isShell) {
    event.respondWith(cacheFirst(request));
    return;
  }
});

function pushNotificationContent(payload) {
  if (!payload || typeof payload !== "object") {
    return { title: "Orch Studio", body: "", data: {} };
  }
  const params = payload.params && typeof payload.params === "object" ? payload.params : {};
  if (payload.code === "push.needs_you" || payload.code === "push.card_error" || payload.code === "push.delivered") {
    const title = params.title ? String(params.title) : String(params.card || "Orch Studio");
    const body = [params.projectName, params.type].filter(Boolean).join(" · ");
    return {
      title,
      body,
      data: { url: payload.url || "/", code: payload.code, params },
      tag: payload.tag || payload.url || "orch-push",
    };
  }
  return {
    title: "Orch Studio",
    body: payload.code ? String(payload.code) : "",
    data: payload,
    tag: payload.tag || "orch-push",
  };
}

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {};
  }
  const content = pushNotificationContent(payload);
  event.waitUntil(
    self.registration.showNotification(content.title, {
      body: content.body,
      data: content.data,
      tag: content.tag,
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data?.url || "/";
  const url = new URL(target, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
      return undefined;
    }),
  );
});
