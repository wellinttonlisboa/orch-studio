import { useRouterState } from "@tanstack/react-router";
import { useMemo, type AnchorHTMLAttributes, type MouseEvent } from "react";
import { parseRoute } from "./hrefs.ts";
import type { Route } from "./types.ts";
import { router } from "./tanstack-tree.tsx";

export function navigate(to: string, replace = false): void {
  void router.navigate({ to, replace });
}

export function useRoute(): Route {
  const location = useRouterState({ select: (s) => s.location });
  const search = typeof location.search === "string" ? location.search : "";
  return useMemo(() => parseRoute(location.pathname, search), [location.pathname, search]);
}

type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { to: string };

/** Link SPA com o mesmo contrato das telas atuais (`to` como string de path). */
export function Link({ to, onClick, ...rest }: LinkProps) {
  const click = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    navigate(to);
  };
  return <a href={to} onClick={click} {...rest} />;
}
