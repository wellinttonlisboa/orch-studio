import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import type { Studio, StudioState } from "../application/studio.ts";

const StudioContext = createContext<Studio | null>(null);

export function StudioProvider({ studio, children }: { studio: Studio; children: ReactNode }) {
  return <StudioContext.Provider value={studio}>{children}</StudioContext.Provider>;
}

export function useStudio(): Studio {
  const studio = useContext(StudioContext);
  if (!studio) throw new Error("StudioProvider missing");
  return studio;
}

export function useStudioState<T>(select: (s: StudioState) => T): T {
  const studio = useStudio();
  return useSyncExternalStore(studio.store.subscribe, () => select(studio.store.get()));
}
