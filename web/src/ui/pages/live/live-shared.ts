import { useEffect, useState } from "react";
import type { DsIconName } from "../../../shared/ui/icons/index.ts";
import type { ToolKind } from "../../../domain/live.ts";

export const KIND_ICON: Record<ToolKind, DsIconName> = {
  read: "eye",
  edit: "edit",
  run: "term",
  search: "search",
  web: "ext",
  plan: "checks",
  other: "bolt",
};

export const KIND_LABEL: Record<ToolKind, string> = {
  read: "Leu",
  edit: "Editou",
  run: "Rodou",
  search: "Buscou",
  web: "Consultou",
  plan: "Planejou",
  other: "Usou",
};

export function useNow(active: boolean): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

export const LIMIT_TEXT = /usage limit|hit your .*limit|limite de uso/i;
