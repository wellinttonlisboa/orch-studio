/** Default device label sent on pairing claim. */
export function defaultDeviceLabel(): string {
  if (typeof navigator === "undefined") return "Mobile device";
  const ua = navigator.userAgent;
  const platform = /iPad/i.test(ua)
    ? "iPad"
    : /iPhone/i.test(ua)
      ? "iPhone"
      : /Android/i.test(ua)
        ? "Android"
        : "Mobile";
  return `${platform} device`;
}
