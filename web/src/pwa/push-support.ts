import { isIosSafari, isStandaloneDisplay } from "./install-hint.ts";
import { serviceWorkerSupported } from "./sw-register.ts";

export type PushPermission = NotificationPermission | "unsupported";

export function notificationApiAvailable(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export function pushManagerAvailable(): boolean {
  return serviceWorkerSupported() && typeof PushManager !== "undefined";
}

/** iOS Safari needs the installed PWA; other browsers need SW + PushManager. */
export function pushEnvironmentUsable(): boolean {
  if (!notificationApiAvailable() || !pushManagerAvailable()) return false;
  if (isIosSafari() && !isStandaloneDisplay()) return false;
  return true;
}

export function currentPushPermission(): PushPermission {
  if (!notificationApiAvailable()) return "unsupported";
  return Notification.permission;
}

export function isAndroidChrome(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return /Android/i.test(ua) && /Chrome/i.test(ua);
}

export function isIphoneLike(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/i.test(navigator.userAgent);
}
