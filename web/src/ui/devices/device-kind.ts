import type { DsIconName } from "../../shared/ui/icons/index.ts";

/** The label is the only hint of the device type (the browser names it when pairing): tablets get their own icon. */
export function deviceIconFor(label: string): DsIconName {
  return /ipad|tablet/i.test(label) ? "tablet" : "phone";
}
