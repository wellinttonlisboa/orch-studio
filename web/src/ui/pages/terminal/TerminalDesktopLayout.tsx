import type { OpenTerminal as OpenTerminalBody, TerminalHub } from "../../../application/terminals.ts";
import type { TerminalInfo } from "../../../domain/terminal.ts";
import { actionButtonClassName } from "../../../shared/ui/ds/action-button.tsx";
import { cn } from "../../../shared/lib/cn.ts";
import { selectedWithChildrenClassName } from "../../../shared/ui/ds/selected.ts";
import { IconButton } from "../../../shared/ui/primitives/icon-button.tsx";
import { Empty } from "../../components/common.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { t } from "../../i18n/index.ts";
import { JournalView, TerminalView } from "../Terminal.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";

export type TerminalDesktopLayoutProps = {
  hub: TerminalHub;
  journal: boolean;
  term: string | null;
  list: TerminalInfo[];
  showing: string;
  current: TerminalInfo | null;
  split: string | null;
  setActive: (id: string) => void;
  setSplit: (id: string | null) => void;
  setPicking: (v: boolean) => void;
  nameOf: (pid: string) => string;
  toJournal: (termId?: string) => void;
  toTerminals: (id?: string) => void;
  onFilterTerm: (term: string | null) => void;
  ask: (t: TerminalInfo) => void;
  again: (t: TerminalInfo) => void;
  open: (b: OpenTerminalBody) => void;
  onSize: (sz: { cols: number; rows: number }) => void;
};

const pageShell = "page hidden h-full min-h-0 max-w-none flex-col lg:flex";

/** The state of a tab's shell: running (blue), ended well (green), ended in error (red). */
function StatusDot({ running, exit }: { running: boolean; exit: number | null }) {
  return (
    <span
      aria-hidden
      className={cn(
        "size-[7px] shrink-0 rounded",
        running ? "bg-agent" : exit === 0 ? "bg-ok" : exit !== null ? "bg-bad" : "bg-[#8a93b8]",
      )}
    />
  );
}

export function TerminalDesktopLayout(props: TerminalDesktopLayoutProps) {
  const {
    hub,
    journal,
    term,
    list,
    showing,
    current,
    split,
    setActive,
    setSplit,
    setPicking,
    nameOf,
    toJournal,
    toTerminals,
    onFilterTerm,
    ask,
    open,
    onSize,
  } = props;

  if (!hub.available)
    return (
      <div className={pageShell}>
        <div className="flex min-h-0 flex-1 flex-col p-6">
          <Empty
            fill
            icon="term"
            title={t("ui.the.terminal.needs.macos.or.linux")}
            text={t("ui.on.windows.use.the.system.terminal")}
          />
        </div>
      </div>
    );

  if (!journal && !current)
    return (
      <div className={pageShell}>
        <div className="flex min-h-0 flex-1 flex-col p-6">
          <Empty
            fill
            icon="term"
            title={t("ui.no.terminal.open")}
            text={t("ui.open.a.shell.in.your.home")}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" className={actionButtonClassName()} onClick={() => toJournal()}>
                  <DsIcon name="journal" size={16} />
                  {t("ui.journal")}
                </button>
                <button
                  type="button"
                  className={actionButtonClassName({ variant: "primary" })}
                  onClick={() => setPicking(true)}
                >
                  <DsIcon name="plus" size={16} />
                  {t("ui.new.terminal")}
                </button>
              </div>
            }
          />
        </div>
      </div>
    );

  return (
    <section className={pageShell} aria-label={journal ? t("ui.journal") : t("ui.terminals.2")}>
      <div className="flex min-h-[52px] shrink-0 items-center gap-1.5 border-b border-line px-3">
        <SegGroup<"terminals" | "journal">
          label={t("ui.view")}
          tabRole
          value={journal ? "journal" : "terminals"}
          onChange={(v) => (v === "journal" ? toJournal() : toTerminals())}
          items={[
            {
              k: "terminals",
              label: t("ui.terminals.2"),
              icon: <DsIcon name="term" size={16} />,
              count: list.length || undefined,
            },
            { k: "journal", label: t("ui.journal"), icon: <DsIcon name="journal" size={16} /> },
          ]}
        />
        {!journal && (
          <>
            <span className="mx-1.5 h-5 w-px shrink-0 bg-line-2" aria-hidden />
            <div
              className="flex min-w-0 items-center gap-1.5 overflow-x-auto [scrollbar-width:thin]"
              role="tablist"
              aria-label={t("ui.open.terminals")}
            >
              {list.map((termInfo) => {
                const on = showing === termInfo.id || split === termInfo.id;
                return (
                  <div
                    key={termInfo.id}
                    role="tab"
                    aria-selected={showing === termInfo.id}
                    className={cn(
                      "inline-flex h-8 shrink-0 cursor-pointer select-none items-center gap-[7px] whitespace-nowrap rounded-[9px] px-2.5 text-[13px] text-muted",
                      on ? selectedWithChildrenClassName : "hover:bg-white/5 hover:text-text",
                    )}
                    onClick={() => setActive(termInfo.id)}
                    onAuxClick={(e) => e.button === 1 && ask(termInfo)}
                  >
                    <StatusDot running={hub.running(termInfo.id)} exit={termInfo.exit} />
                    <b className="font-semibold">{nameOf(termInfo.project)}</b>
                    <span className="font-mono text-[11.5px] font-normal text-faint">{termInfo.title}</span>
                    <button
                      type="button"
                      className="grid place-items-center border-0 bg-transparent p-0 text-faint hover:text-text"
                      aria-label={t("ui.close.4", { name: termInfo.title })}
                      onClick={(e) => {
                        e.stopPropagation();
                        ask(termInfo);
                      }}
                    >
                      <DsIcon name="x" size={16} />
                    </button>
                  </div>
                );
              })}
            </div>
            <IconButton
              label={t("ui.new.terminal")}
              className="size-[34px]"
              data-hint={t("ui.new.terminal")}
              onClick={() => setPicking(true)}
            >
              <DsIcon name="plus" size={16} />
            </IconButton>
            <span className="flex-1" />
            <IconButton
              label={split ? t("ui.unsplit") : t("ui.split.side.by.side")}
              tone={split ? "open" : "closed"}
              className="size-[34px]"
              data-hint={split ? t("ui.unsplit") : t("ui.split.side.by.side")}
              aria-pressed={!!split}
              disabled={!split && list.length < 2}
              onClick={() => setSplit(split ? null : (list.find((x) => x.id !== current?.id)?.id ?? null))}
            >
              <DsIcon name="split" size={16} />
            </IconButton>
          </>
        )}
      </div>

      {journal ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <JournalView
            term={term}
            onClose={() => toTerminals()}
            onFilterTerm={onFilterTerm}
            onTerminal={(id) => toTerminals(id)}
            onNew={(b) => open(b)}
          />
        </div>
      ) : current ? (
        <div className={cn("flex min-h-0 flex-1", split && "[&>*]:min-w-0 [&>*]:flex-1")}>
          <TerminalView key={current.id} id={current.id} focus onSize={onSize} />
          {split && split !== current.id && list.some((x) => x.id === split) && (
            <div className="flex min-w-0 flex-1 flex-col border-l border-line-2">
              <TerminalView key={split} id={split} />
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
