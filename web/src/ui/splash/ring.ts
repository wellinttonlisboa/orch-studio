import { RING_STROKE, type RingSize } from "../../shared/ui/icons/splash-ring.tsx";
import { SPLASH_STEPS } from "./steps.ts";

export const RING_DESKTOP: RingSize = { ring: 152, mark: 96 };
export const RING_TOUCH: RingSize = { ring: 132, mark: 80 };

/** Corner radius of the app icon as a share of its side (186 of 824 in the SplashMark viewBox). */
const MARK_CORNER_RATIO = 186 / 824;

/** Distance from the icon centre to the farthest point of its rounded corner. */
export function markCornerReach(mark: number): number {
  const corner = mark * MARK_CORNER_RATIO;
  return (mark / 2 - corner) * Math.SQRT2 + corner;
}

/** Radius of the ring's inner edge. */
export function ringInnerRadius(ring: number): number {
  return ring / 2 - RING_STROKE;
}

/** Free space between the icon's corners and the ring's inner edge. */
export function ringClearance(size: RingSize): number {
  return ringInnerRadius(size.ring) - markCornerReach(size.mark);
}

/**
 * Share of the ring that is filled. While booting, the step being run counts as reached; after a failure only the
 * steps that finished count.
 */
export function ringPercent(stepIndex: number, failed: boolean): number {
  const total = SPLASH_STEPS.length;
  const reached = failed ? stepIndex : stepIndex + 1;
  return (Math.max(0, Math.min(reached, total)) * 100) / total;
}
