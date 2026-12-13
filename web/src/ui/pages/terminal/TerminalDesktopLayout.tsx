import type { OpenTerminal as OpenTerminalBody, TerminalHub } from "../../../application/terminals.ts";
import type { TerminalInfo } from "../../../domain/terminal.ts";
import { Empty } from "../../components/common.tsx";
import { Segmented } from "../../components/segmented.tsx";
import { Icon } from "../../icons.tsx";
import { href, Link } from "../../router/index.ts";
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

  const unavailable = (
    <div className="page term-page hidden lg:flex">
      <div className="term-head">
        <div className="col" style={{ gap: 2, flex: 1 }}>
          <h1>{t("ui.terminal")}</h1>
          <span className="muted">{t("ui.shells.in.your.home.folder.projects")}</span>
        </div>
      </div>
      <div className="card">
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
    <div className="page term-page hidden lg:flex">
      <div className="term-head">
        <div className="col" style={{ gap: 2, flex: 1 }}>
          <h1>{t("ui.terminal")}</h1>
          <span className="muted">{t("ui.shells.in.your.home.folder.projects")}</span>
        </div>
        <button type="button" className="btn primary glow" onClick={() => setPicking(true)}>
          <Icon name="plus" size={16} stroke={2.2} />
          {t("ui.new.terminal")}
        </button>
      </div>

      <section
        className={`term-area ${journal ? "journal-area" : ""}`}
        aria-label={journal ? t("ui.journal") : t("ui.terminals.2")}
      >
        <div className="term-toolbar">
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
                after: list.length ? <span className="seg-count">{list.length}</span> : null,
              },
              { value: "journal", label: t("ui.journal"), icon: "journal" },
            ]}
          />
          {!journal && (
            <>
              <span className="term-toolbar-sep" aria-hidden />
              <div className="term-tabs" role="tablist" aria-label={t("ui.open.terminals")}>
                {list.map((termInfo) => (
                  <div
                    key={termInfo.id}
                    role="tab"
                    aria-selected={showing === termInfo.id}
                    className={`term-tab ${showing === termInfo.id ? "on" : ""}`}
                    onClick={() => setActive(termInfo.id)}
                    onAuxClick={(e) => e.button === 1 && ask(termInfo)}
                  >
                    {hub.running(termInfo.id) && <span className="term-live" />}
                    <span className="col" style={{ gap: 0, minWidth: 0, flex: 1, lineHeight: 1.25 }}>
                      <b className="term-tab-title">{nameOf(termInfo.project)}</b>
                      <span className="mono faint ellipsis" style={{ fontSize: 11.5 }}>
                        {termInfo.title}
                      </span>
                    </span>
                    <button
                      type="button"
                      className="term-x"
                      aria-label={t("ui.close.4", { name: termInfo.title })}
                      onClick={(e) => {
                        e.stopPropagation();
                        ask(termInfo);
                      }}
                    >
                      <Icon name="close" size={11} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="term-plus"
                  aria-label={t("ui.new.terminal")}
                  onClick={() => setPicking(true)}
                >
                  <Icon name="plus" size={15} />
                </button>
              </div>
              <span className="spacer" />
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

        <div className="term-panel">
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
              <div className="term-bar">
                <span className="faint">{nameOf(current.project)}</span>
                <Icon name={kindIcon(current)} size={13} />
                <b className="term-cwd" title={current.cwd}>
                  {shortPath(current.cwd)}
                </b>
                {current.card && current.project && (
                  <Link to={href.card(current.project, current.card)} className="chip">
                    #{current.card}
                  </Link>
                )}
                <span className="spacer" />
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
              <div className={`term-body ${split ? "split" : ""}`}>
                <TerminalView key={current.id} id={current.id} focus onSize={onSize} />
                {split && split !== current.id && list.some((x) => x.id === split) && (
                  <div className="term-second">
                    <TerminalView key={split} id={split} />
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="term-empty">
              <Empty
                icon="terminal"
                title={t("ui.no.terminal.open")}
                text={t("ui.open.a.shell.in.your.home")}
                action={
                  <button className="btn primary" onClick={() => setPicking(true)}>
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
