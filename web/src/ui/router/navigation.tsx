import { useRouterState } from "@tanstack/react-router";
import { useMemo, type AnchorHTMLAttributes, type MouseEvent } from "react";
import { parseRoute } from "./hrefs.ts";
import type { Route } from "./types.ts";
import { router } from "./tanstack-tree.tsx";

export function navigate(to: string, replace = false): void {
  void router.navigate({ to, replace });
}

/** The route of a router location. TanStack parses location.search into an object; the raw query is searchStr. */
export function routeOf(location: { pathname: string; searchStr: string }): Route {
  return parseRoute(location.pathname, location.searchStr);
}

export function useRoute(): Route {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const searchStr = useRouterState({ select: (s) => s.location.searchStr });
  return useMemo(() => routeOf({ pathname, searchStr }), [pathname, searchStr]);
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
