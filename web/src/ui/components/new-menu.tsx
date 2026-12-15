// New: card (full flow) or session (change without a card). Shortcuts C and S in a project.
import { t } from "../i18n/index.ts";
import { useEffect } from "react";
import { RailTip } from "./rail-tip.tsx";
import { shellRailBtnClassName } from "../../shared/ui/ds/shell-chrome.tsx";
import { workBlock } from "../../domain/health.ts";
import { useProjectHealth } from "../context.tsx";
import { href, navigate } from "../router/index.ts";
import { DsIcon } from "../../shared/ui/icons/index.ts";
import { Kbd } from "../../shared/ui/ds/kbd.tsx";
import {
  MenuContent,
  MenuHint,
  MenuItem,
  MenuLabel,
  MenuRoot,
  MenuSeparator,
  MenuTrigger,
} from "../../shared/ui/ds/menu.tsx";
import { SplitButton, SplitMenuFooter } from "../../shared/ui/ds/split-button.tsx";
import { useState } from "react";

export type NewKind = "card" | "session";
const LAST = "orch-studio-new";

function lastKind(): NewKind {
  try {
    return localStorage.getItem(LAST) === "session" ? "session" : "card";
  } catch {
    return "card";
  }
}

export function startNew(pid: string, kind: NewKind): void {
  try {
    localStorage.setItem(LAST, kind);
  } catch {
    /* storage may be off */
  }
  navigate(kind === "card" ? href.newCard(pid) : href.sessions(pid, "new"));
}

const OPTIONS: {
  kind: NewKind;
  icon: "card" | "chat";
  titleKey: string;
  shortKey: string;
  textKey: string;
  key: string;
}[] = [
  {
    kind: "card",
    icon: "card",
    titleKey: "overlay.new.card.title",
    shortKey: "overlay.new.card.subtitle",
    textKey: "overlay.new.card.description",
    key: "C",
  },
  {
    kind: "session",
    icon: "chat",
    titleKey: "overlay.new.session.title",
    shortKey: "overlay.new.session.subtitle",
    textKey: "overlay.new.session.description",
    key: "S",
  },
];

export function useWorkBlock(pid: string | null): string | null {
  const health = useProjectHealth(pid ?? undefined);
  const check = workBlock(health);
  if (!check) return null;
  return check.key === "context" ? t("overlay.new.blocked.noContext") : t("overlay.new.blocked.health");
}

function NewOptions({ pid, compact, onDone }: { pid: string; compact?: boolean; onDone: () => void }) {
  const blocked = useWorkBlock(pid);
  return (
    <>
      {compact && <MenuLabel>{t("overlay.new.label")}</MenuLabel>}
      {blocked && (
        <MenuHint className="flex items-start gap-2 text-you-ink">
          <DsIcon name="lock" size={16} className="mt-0.5 shrink-0" />
          {blocked}
        </MenuHint>
      )}
      {OPTIONS.map((o, i) => (
        <MenuItem
          key={o.kind}
          disabled={!!blocked}
          className={compact ? "min-h-9" : "min-h-[54px] items-start py-2"}
          onSelect={() => {
            onDone();
            startNew(pid, o.kind);
          }}
        >
          <span
            className={`grid size-8 shrink-0 place-items-center rounded-[9px] bg-raised text-text-2 ${i === 0 && !compact ? "ring-1 ring-line-2" : ""}`}
          >
            <DsIcon name={o.icon} size={16} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <b className="text-[13.5px]">{t(o.titleKey)}</b>
              {!compact && <Kbd className="ml-auto">{o.key}</Kbd>}
            </span>
            <span className="block text-xs text-faint">{t(compact ? o.shortKey : o.textKey)}</span>
          </span>
          {compact && <Kbd>{o.key}</Kbd>}
        </MenuItem>
      ))}
    </>
  );
}

export function NewButton({ pid }: { pid: string }) {
  const last = lastKind();
  const blocked = useWorkBlock(pid);
  return (
    <SplitButton
      icon="plus"
      label={t("overlay.new.label")}
      disabled={!!blocked}
      hint={last === "card" ? t("overlay.new.card.title") : t("overlay.new.session.title")}
      menuLabel={t("overlay.new.chooseKind")}
      menuWidth={340}
      onClick={() => startNew(pid, last)}
    >
      <NewOptions pid={pid} onDone={() => undefined} />
      <SplitMenuFooter>
        {t("overlay.new.footer.split", {
          kind: t(last === "card" ? "overlay.new.kind.card" : "overlay.new.kind.session"),
        })}
      </SplitMenuFooter>
    </SplitButton>
  );
}

export function NewRailButton({ pid, on }: { pid: string; on: boolean }) {
  const [open, setOpen] = useState(false);
  const blocked = useWorkBlock(pid);
  return (
    <MenuRoot open={open} onOpenChange={setOpen}>
      <MenuTrigger asChild>
        <button
          type="button"
          className={shellRailBtnClassName(on || open)}
          aria-label={t("overlay.new.label")}
          disabled={!!blocked}
        >
          <DsIcon name="plus" size={20} />
          <RailTip label={t("overlay.new.label")} sub={t("overlay.new.railSub")} />
        </button>
      </MenuTrigger>
      <MenuContent side="right" align="start" className="w-[340px]">
        <NewOptions pid={pid} compact onDone={() => setOpen(false)} />
        <MenuSeparator />
        <MenuHint>{t("overlay.new.footer.rail")}</MenuHint>
      </MenuContent>
    </MenuRoot>
  );
}

export function useNewShortcuts(pid: string | null): void {
  const blocked = useWorkBlock(pid);
  useEffect(() => {
    if (!pid || blocked) return;
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      if (document.querySelector("[role=dialog]")) return;
      const k = e.key.toLowerCase();
      if (k === "c" || k === "s") {
        e.preventDefault();
        startNew(pid, k === "c" ? "card" : "session");
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [pid, blocked]);
}
