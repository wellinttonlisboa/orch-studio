import { useEffect, useState } from "react";
import { cn } from "../../../shared/lib/cn.ts";
import { selectedWithChildrenClassName } from "../../../shared/ui/ds/selected.ts";
import type { OpenTerminal as OpenTerminalBody } from "../../../application/terminals.ts";
import type { TerminalHub } from "../../../application/terminals.ts";
import type { TerminalInfo } from "../../../domain/terminal.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { inlineChipClassName } from "../../../shared/ui/ds/inline-chip.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { SwipeTabs } from "../../../shared/ui/primitives/swipe-tabs.tsx";
import { Empty } from "../../components/common.tsx";
import { Icon } from "../../icons.tsx";
import { href, Link } from "../../router/index.ts";
import { t } from "../../i18n/index.ts";
import { BarButton, JournalView, TerminalView, kindIcon, shortPath } from "../Terminal.tsx";

export type TerminalMobileLayoutProps = {
  hub: TerminalHub;
  journal: boolean;
  term: string | null;
  list: TerminalInfo[];
  showing: string;
  current: TerminalInfo | null;
  setActive: (id: string) => void;
  setPicking: (v: boolean) => void;
  nameOf: (pid: string) => string;
  toJournal: (termId?: string) => void;
  toTerminals: (id?: string) => void;
  onFilterTerm: (term: string | null) => void;
  ask: (t: TerminalInfo) => void;
  open: (b: OpenTerminalBody) => void;
};

function ReadOnlyShellBanner() {
  return (
    <div
      className="flex gap-3 rounded-xl border border-line border-l-[3px] border-l-faint bg-panel px-3.5 py-3"
      role="status"
      data-testid="terminal-mobile-readonly-banner"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-line-2 bg-raised text-muted">
        <DsIcon name="monitor" size={18} />
      </span>
      <div className="min-w-0">
        <div className="text-[13.5px] font-semibold text-text">{t("ui.terminal.mobile.shell_on_desktop.title")}</div>
        <div className="mt-0.5 text-[12.5px] leading-snug text-muted">
          {t("ui.terminal.mobile.shell_on_desktop.text")}
        </div>
      </div>
    </div>
  );
}

function MobileTerminalsPanel({
  hub,
  list,
  showing,
  current,
  setActive,
  setPicking,
  nameOf,
  ask,
  toJournal,
}: Pick<
  TerminalMobileLayoutProps,
  "hub" | "list" | "showing" | "current" | "setActive" | "setPicking" | "nameOf" | "ask" | "toJournal"
>) {
  if (!list.length) {
    return (
      <EmptyState icon="term" title={t("ui.no.terminal.open")} text={t("ui.open.a.shell.in.your.home")}>
        <Button variant="primary" size={36} icon="plus" onClick={() => setPicking(true)}>
          {t("ui.new.terminal")}
        </Button>
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-3" data-read-only="" data-testid="terminal-mobile-shell">
      <ReadOnlyShellBanner />
      <div
        className="flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="tablist"
        aria-label={t("ui.open.terminals")}
      >
        {list.map((termInfo) => {
          const on = showing === termInfo.id;
          return (
            <button
              key={termInfo.id}
              type="button"
              role="tab"
              aria-selected={on}
              className={[
                "mobile-touch flex min-h-11 max-w-[200px] shrink-0 flex-col rounded-xl border px-3 py-2 text-left",
                on ? cn(selectedWithChildrenClassName, "border-transparent") : "border-line-2 bg-panel",
              ].join(" ")}
              onClick={() => setActive(termInfo.id)}
            >
              <span className="flex items-center gap-1.5">
                {hub.running(termInfo.id) && (
                  <span
                    className="size-[7px] shrink-0 rounded bg-agent shadow-[0_0_8px_var(--color-agent)]"
                    aria-hidden
                  />
                )}
                <span className="truncate text-[13px] font-semibold text-text">{nameOf(termInfo.project)}</span>
              </span>
              <span className="truncate font-mono text-xs text-faint">{termInfo.title}</span>
            </button>
          );
        })}
        <button
          type="button"
          className="mobile-touch grid size-11 shrink-0 place-items-center rounded-xl border border-line-2 bg-panel text-muted"
          aria-label={t("ui.new.terminal")}
          onClick={() => setPicking(true)}
        >
          <Icon name="plus" size={18} />
        </button>
      </div>

      {current ? (
        <div className="flex min-h-[240px] flex-1 flex-col overflow-hidden rounded-2xl border border-line bg-bg">
          <div className="flex min-h-11 flex-wrap items-center gap-2 border-b border-line px-3 py-2 text-[12.5px]">
            <span className="text-faint">{nameOf(current.project)}</span>
            <Icon name={kindIcon(current)} size={13} className="text-muted" />
            <b className="min-w-0 truncate font-mono text-xs font-semibold" title={current.cwd}>
              {shortPath(current.cwd)}
            </b>
            {current.card && current.project && (
              <Link to={href.card(current.project, current.card)} className={inlineChipClassName()}>
                #{current.card}
              </Link>
            )}
            <span className="flex-1" />
            <BarButton icon="journal" label={t("ui.this.terminal.s.journal")} onClick={() => toJournal(current.id)} />
            <BarButton icon="close" label={t("ui.close.the.terminal.2")} onClick={() => ask(current)} />
          </div>
          <TerminalView key={current.id} id={current.id} readOnly />
        </div>
      ) : null}
    </div>
  );
}

export function TerminalMobileLayout(props: TerminalMobileLayoutProps) {
  const {
    hub,
    journal,
    term,
    list,
    showing,
    current,
    setActive,
    setPicking,
    nameOf,
    toJournal,
    toTerminals,
    onFilterTerm,
    ask,
    open,
  } = props;

  const [tab, setTab] = useState(journal ? "journal" : "terminals");

  useEffect(() => {
    setTab(journal ? "journal" : "terminals");
  }, [journal]);

  const onTab = (next: string) => {
    setTab(next);
    if (next === "journal") toJournal(term ?? undefined);
    else toTerminals(showing || undefined);
  };

  if (!hub.available) {
    return (
      <div className="term-mobile flex flex-col gap-3 px-4 pb-24 pt-3 lg:hidden" data-testid="terminal-mobile">
        <Empty
          icon="terminal"
          title={t("ui.the.terminal.needs.macos.or.linux")}
          text={t("ui.on.windows.use.the.system.terminal")}
        />
      </div>
    );
  }

  const tabs = [
    {
      key: "terminals",
      label: t("ui.terminals.2"),
      panel: (
        <MobileTerminalsPanel
          hub={hub}
          list={list}
          showing={showing}
          current={current}
          setActive={setActive}
          setPicking={setPicking}
          nameOf={nameOf}
          ask={ask}
          toJournal={toJournal}
        />
      ),
    },
    {
      key: "journal",
      label: t("ui.journal"),
      panel: (
        <div className="flex min-h-0 flex-1 flex-col" data-testid="terminal-mobile-journal">
          <JournalView
            term={term}
            onClose={() => toTerminals()}
            onFilterTerm={onFilterTerm}
            onTerminal={(id) => {
              toTerminals(id);
              setTab("terminals");
            }}
            onNew={(b) => open(b)}
            mobileDetail
            hideToolbar
          />
        </div>
      ),
    },
  ];

  return (
    <div className="term-mobile flex flex-col px-4 pb-24 pt-3 lg:hidden" data-testid="terminal-mobile">
      <SwipeTabs label={t("ui.terminal")} value={tab} onChange={onTab} stretch mobileShell items={tabs} />
      <button
        type="button"
        className="mobile-fab fixed right-4 z-30 inline-flex h-[52px] items-center gap-2 rounded-[14px] bg-gradient-to-br from-violet to-violet-2 px-4 text-[15px] font-semibold text-white shadow-[0_10px_26px_-8px_#6d5cffcc] max-lg:bottom-[calc(110px+env(safe-area-inset-bottom))] lg:hidden"
        onClick={() => setPicking(true)}
      >
        <DsIcon name="plus" size={20} className="text-white" />
        {t("ui.new.terminal")}
      </button>
    </div>
  );
}
