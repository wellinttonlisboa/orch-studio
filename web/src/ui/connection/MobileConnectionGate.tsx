import type { ReactNode } from "react";
import { cn } from "../../shared/lib/cn.ts";
import { useMobileConnectionChrome } from "./useMobileConnectionChrome.ts";
import { MobileConnectionBanner } from "./MobileConnectionBanner.tsx";
import { MobileConnectionFullScreen } from "./MobileConnectionFullScreen.tsx";

export function MobileConnectionGate({ children }: { children: ReactNode }) {
  const { mobile, locked, fullScreen } = useMobileConnectionChrome();

  if (!mobile) return <>{children}</>;

  return (
    <>
      <MobileConnectionFullScreen />
      {fullScreen ? null : (
        <>
          <div className="max-md:px-2 max-md:pt-2">
            <MobileConnectionBanner />
          </div>
          <div
            className={cn(locked && "max-md:pointer-events-none max-md:select-none max-md:opacity-[0.72]")}
            aria-busy={locked || undefined}
          >
            {children}
          </div>
        </>
      )}
    </>
  );
}
