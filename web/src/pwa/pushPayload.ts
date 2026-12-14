/** Maps server push JSON ({ code, params }) to notification display fields (mirrors sw-source.js). */

export type PushPayload = {
  code?: string;
  params?: Record<string, string>;
  url?: string;
  tag?: string;
};

export function pushNotificationContent(payload: PushPayload | null | undefined): {
  title: string;
  body: string;
  data: Record<string, unknown>;
  tag: string;
} {
  if (!payload || typeof payload !== "object") {
    return { title: "Orch Studio", body: "", data: {}, tag: "orch-push" };
  }
  const params = payload.params && typeof payload.params === "object" ? payload.params : {};
  if (
    payload.code === "push.needs_you" ||
    payload.code === "push.card_error" ||
    payload.code === "push.delivered"
  ) {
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
    data: payload as Record<string, unknown>,
    tag: payload.tag || "orch-push",
  };
}
