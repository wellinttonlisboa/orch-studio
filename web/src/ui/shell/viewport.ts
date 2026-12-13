import { useSyncExternalStore } from "react";

export type ViewportTier = "phone" | "tablet" | "desktop";

function readTier(): ViewportTier {
  if (typeof window === "undefined") return "desktop";
  const w = window.innerWidth;
  if (w >= 1024) return "desktop";
  if (w >= 768) return "tablet";
  return "phone";
}

function subscribeTier(onChange: () => void): () => void {
  const mqMd = window.matchMedia("(min-width: 768px)");
  const mqLg = window.matchMedia("(min-width: 1024px)");
  const handler = () => onChange();
  mqMd.addEventListener("change", handler);
  mqLg.addEventListener("change", handler);
  return () => {
    mqMd.removeEventListener("change", handler);
    mqLg.removeEventListener("change", handler);
  };
}

/** phone &lt;768px, tablet 768–1023px, desktop 1024px+ (Tailwind md / lg). */
export function useViewportTier(): ViewportTier {
  return useSyncExternalStore(subscribeTier, readTier, () => "desktop");
}
