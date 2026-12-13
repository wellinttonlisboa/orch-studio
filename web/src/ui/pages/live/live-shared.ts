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
  read: "ui.read.2",
  edit: "ui.edited.2",
  run: "ui.ran",
  search: "ui.searched",
  web: "ui.fetched",
  plan: "ui.planned",
  other: "ui.used.2",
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
