import type { StudioApi } from "../application/ports.ts";
import { registerAppServiceWorker } from "./sw-register.ts";

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const base64Safe = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64Safe);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function subscriptionToBody(sub: PushSubscription): {
  endpoint: string;
  keys: { p256dh: string; auth: string };
} {
  const json = sub.toJSON();
  const keys = json.keys;
  if (!json.endpoint || !keys?.p256dh || !keys.auth) {
    throw new Error("push.invalid_subscription");
  }
  return { endpoint: json.endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

export async function subscribeDevicePush(api: StudioApi): Promise<void> {
  const registration = await registerAppServiceWorker({ onWaiting: () => {} });
  if (!registration?.pushManager) throw new Error("push.unavailable");
  const vapid = await api.pushVapidPublic();
  const existing = await registration.pushManager.getSubscription();
  if (existing) {
    await api.pushSubscribe(subscriptionToBody(existing));
  } else {
    const sub = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapid.publicKey) as BufferSource,
    });
    await api.pushSubscribe(subscriptionToBody(sub));
  }
  await api.pushPreferencesUpdate({
    enabled: true,
    notifyYou: true,
    notifyBad: true,
    notifyOk: false,
  });
}

export async function unsubscribeDevicePush(api: StudioApi): Promise<void> {
  const registration = await registerAppServiceWorker({ onWaiting: () => {} });
  const sub = await registration?.pushManager?.getSubscription();
  if (sub) {
    const body = subscriptionToBody(sub);
    try {
      await api.pushUnsubscribe({ endpoint: body.endpoint });
    } finally {
      await sub.unsubscribe();
    }
  }
  await api.pushPreferencesUpdate({ enabled: false });
}
