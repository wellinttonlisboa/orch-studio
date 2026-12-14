import type { OpenTerminal as OpenTerminalBody, TerminalHub } from "../../../application/terminals.ts";
import type { TerminalInfo } from "../../../domain/terminal.ts";
import { Empty } from "../../components/common.tsx";
import { Segmented } from "../../components/segmented.tsx";
import { Icon } from "../../icons.tsx";
import { href, Link } from "../../router/index.ts";
import { actionButtonClassName } from "../../../shared/ui/ds/action-button.tsx";
import { inlineChipClassName } from "../../../shared/ui/ds/inline-chip.tsx";
import { cardClassName } from "../../../shared/ui/ds/surface.tsx";
import { t } from "../../i18n/index.ts";
import { BarButton, JournalView, TerminalView, kindIcon, shortPath } from "../Terminal.tsx";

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

function RunningDot() {
  return <span className="size-[7px] shrink-0 rounded bg-agent shadow-[0_0_8px_var(--color-agent)]" aria-hidden />;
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
    again,
    open,
    onSize,
  } = props;

  const pageShell = "page hidden h-full max-w-none flex-col gap-3.5 pb-4 lg:flex";

  const unavailable = (
    <div className={pageShell}>
      <div className="flex items-end gap-2.5">
        <div className="flex flex-1 flex-col gap-0.5">
          <h1 className="text-[28px] font-bold">{t("ui.terminal")}</h1>
          <span className="text-muted">{t("ui.shells.in.your.home.folder.projects")}</span>
        </div>
      </div>
      <div className={cardClassName()}>
        <Empty
          icon="terminal"
          title={t("ui.the.terminal.needs.macos.or.linux")}
          text={t("ui.on.windows.use.the.system.terminal")}
        />
      </div>
    </div>
  );

  if (!hub.available) return unavailable;

  return (
    <div className={pageShell}>
      <div className="flex items-end gap-2.5">
        <div className="flex flex-1 flex-col gap-0.5">
          <h1 className="text-[28px] font-bold">{t("ui.terminal")}</h1>
          <span className="text-muted">{t("ui.shells.in.your.home.folder.projects")}</span>
        </div>
        <button
          type="button"
          className={actionButtonClassName({ variant: "primary", glow: true })}
          onClick={() => setPicking(true)}
        >
          <Icon name="plus" size={16} stroke={2.2} />
          {t("ui.new.terminal")}
        </button>
      </div>

      <section
        className={["flex min-h-[360px] flex-1 flex-col", journal ? "rounded-[14px]" : ""].join(" ")}
        aria-label={journal ? t("ui.journal") : t("ui.terminals.2")}
      >
        <div className="flex min-h-[52px] items-end gap-2 border-b border-line px-1">
          <Segmented
            label={t("ui.view")}
            tabs
            size="sm"
            value={journal ? "journal" : "terminals"}
            onChange={(v) => (v === "journal" ? toJournal() : toTerminals())}
            options={[
              {
                value: "terminals",
                label: t("ui.terminals.2"),
                icon: "terminal",
                after: list.length ? (
                  <span className="ml-1 text-xs font-semibold text-faint">{list.length}</span>
                ) : null,
              },
              { value: "journal", label: t("ui.journal"), icon: "journal" },
            ]}
          />
          {!journal && (
            <>
              <span className="mx-1 mb-[7px] h-5 w-px shrink-0 bg-line-2" aria-hidden />
              <div
                className="flex min-w-0 flex-1 items-end gap-0.5 overflow-x-auto px-1 [scrollbar-width:thin]"
                role="tablist"
                aria-label={t("ui.open.terminals")}
              >
                {list.map((termInfo) => {
                  const on = showing === termInfo.id;
                  return (
                    <div
                      key={termInfo.id}
                      role="tab"
                      aria-selected={on}
                      className={[
                        "inline-flex h-[34px] min-w-[150px] max-w-[240px] cursor-pointer select-none items-center gap-2 rounded-t-[10px] border border-b-0 border-transparent px-3 pl-3 text-[12.5px] text-muted",
                        on
                          ? "z-[1] -mb-px border-line-2 bg-[#0b1022] font-semibold text-text"
                          : "hover:bg-[#0f1530] hover:text-text",
                      ].join(" ")}
                      onClick={() => setActive(termInfo.id)}
                      onAuxClick={(e) => e.button === 1 && ask(termInfo)}
                    >
                      {hub.running(termInfo.id) && <RunningDot />}
                      <span className="flex min-w-0 flex-1 flex-col gap-0 leading-tight">
                        <b className="min-w-0 truncate font-semibold">{nameOf(termInfo.project)}</b>
                        <span className="font-mono text-faint truncate text-xs">{termInfo.title}</span>
                      </span>
                      <button
                        type="button"
                        className="grid size-5 place-items-center rounded-md border-0 bg-transparent p-0 text-faint hover:bg-white/10 hover:text-text"
                        aria-label={t("ui.close.4", { name: termInfo.title })}
                        onClick={(e) => {
                          e.stopPropagation();
                          ask(termInfo);
                        }}
                      >
                        <Icon name="close" size={12} />
                      </button>
                    </div>
                  );
                })}
                <button
                  type="button"
                  className="mb-px grid size-8 place-items-center rounded-lg border-0 bg-transparent text-muted hover:bg-[#18203d] hover:text-text"
                  aria-label={t("ui.new.terminal")}
                  onClick={() => setPicking(true)}
                >
                  <Icon name="plus" size={15} />
                </button>
              </div>
              <span className="ml-auto" />
              <BarButton
                icon="split"
                label={split ? t("ui.unsplit") : t("ui.split.side.by.side")}
                on={!!split}
                onClick={() => setSplit(split ? null : (list.find((x) => x.id !== current?.id)?.id ?? null))}
                disabled={!split && list.length < 2}
              />
            </>
          )}
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-b-[14px] rounded-tr-[14px] border border-line-2 bg-[#0a0e1ef0]">
          {journal ? (
            <JournalView
              term={term}
              onClose={() => toTerminals()}
              onFilterTerm={onFilterTerm}
              onTerminal={(id) => toTerminals(id)}
              onNew={(b) => open(b)}
            />
          ) : current ? (
            <>
              <div className="flex min-h-[46px] items-center gap-2.5 border-b border-line px-3 py-2 pl-4 text-[12.5px]">
                <span className="text-faint">{nameOf(current.project)}</span>
                <Icon name={kindIcon(current)} size={13} />
                <b className="truncate text-[13px] font-semibold" title={current.cwd}>
                  {shortPath(current.cwd)}
                </b>
                {current.card && current.project && (
                  <Link to={href.card(current.project, current.card)} className={inlineChipClassName()}>
                    #{current.card}
                  </Link>
                )}
                <span className="ml-auto" />
                <BarButton
                  icon="stop"
                  label={t("ui.stop.the.command.ctrl.c")}
                  onClick={() => hub.interrupt(current.id)}
                  disabled={!hub.running(current.id)}
                />
                <BarButton
                  icon="plus"
                  label={t("ui.new.terminal.in.this.folder")}
                  onClick={() => void again(current)}
                />
                <BarButton
                  icon="journal"
                  label={t("ui.this.terminal.s.journal")}
                  onClick={() => toJournal(current.id)}
                />
                <BarButton icon="close" label={t("ui.close.the.terminal.2")} onClick={() => ask(current)} />
              </div>
              <div className={`flex min-h-0 flex-1 ${split ? "[&>*]:min-w-0 [&>*]:flex-1" : ""}`}>
                <TerminalView key={current.id} id={current.id} focus onSize={onSize} />
                {split && split !== current.id && list.some((x) => x.id === split) && (
                  <div className="flex min-w-0 flex-1 flex-col border-l border-line">
                    <TerminalView key={split} id={split} />
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="grid flex-1 place-items-center">
              <Empty
                icon="terminal"
                title={t("ui.no.terminal.open")}
                text={t("ui.open.a.shell.in.your.home")}
                action={
                  <button className={actionButtonClassName({ variant: "primary" })} onClick={() => setPicking(true)}>
                    <Icon name="plus" size={16} stroke={2.2} />
                    {t("ui.new.terminal")}
                  </button>
                }
              />
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
