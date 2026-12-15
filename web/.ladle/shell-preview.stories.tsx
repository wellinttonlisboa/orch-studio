import { TopActions } from "../src/shared/ui/ds/top-actions.tsx";
import {
  shellRailBtnClassName,
  shellRailNavClassName,
  shellStatusBarClassName,
  shellTopbarClassName,
} from "../src/shared/ui/ds/shell-chrome.tsx";
import { DsIcon, OrchMark } from "../src/shared/ui/icons/index.ts";
import { Kbd } from "../src/shared/ui/ds/kbd.tsx";
import { t } from "../src/ui/i18n/index.ts";

/** Static desktop shell chrome (approved layout: full-width top bar, flush rail, flat status bar). */
export const ShellPreview = () => (
  <div className="flex h-[720px] w-full max-w-[1200px] flex-col overflow-hidden rounded-2xl border border-line bg-bg text-text shadow-[0_24px_60px_-12px_#000c]">
    <header className={shellTopbarClassName()} role="banner">
      <div className="shell-topbar-left">
        <span className="-ml-3.5 inline-flex items-center gap-2.5">
          <OrchMark size={36} className="translate-x-0.5" />
          <img src="/orch-logo.png" alt="" className="h-7 w-auto" />
        </span>
      </div>
      <div className="shell-topbar-center">
        <button type="button" className="shell-topbar-search">
          <DsIcon name="search" size={16} />
          <span className="shell-topbar-search-text">{t("ui.search.project.card.or.action")}</span>
          <Kbd className="shell-topbar-kbd ml-auto">{t("ui.k.2")}</Kbd>
        </button>
      </div>
      <div className="shell-topbar-right">
        <TopActions
          profile={{
            user: "wl",
            name: "Wellintton Lisboa",
            email: "wlisboa@outlook.com",
            login: "wl",
            host: "",
            client: "",
            since: "",
            fromGit: true,
            avatar: null,
          }}
          version="2.13.0"
          doctorState="warn"
          notifications={<span className="text-xs text-faint">(popover)</span>}
          onOpenSettings={() => undefined}
          onOpenProfile={() => undefined}
          onSignOut={() => undefined}
        />
      </div>
    </header>
    <div className="flex min-h-0 flex-1">
      <nav className={shellRailNavClassName()} aria-label="Rail">
        <span className={shellRailBtnClassName(true)}>
          <DsIcon name="folder" size={20} />
        </span>
        <span className={shellRailBtnClassName()}>
          <DsIcon name="home" size={20} />
        </span>
        <span className={shellRailBtnClassName()}>
          <DsIcon name="flag" size={20} />
        </span>
        <div className="flex-1" />
        <span className={`${shellRailBtnClassName()} relative`}>
          <DsIcon name="term" size={20} />
          <span className="absolute -right-1 -top-1 grid min-h-4 min-w-4 place-items-center rounded-lg bg-agent px-1 text-[10px] font-bold text-bg">
            2
          </span>
        </span>
        <span className={shellRailBtnClassName()}>
          <DsIcon name="update" size={20} />
        </span>
      </nav>
      <main className="flex flex-1 items-center justify-center bg-gradient-to-b from-transparent to-panel/40 p-8 text-faint">
        {t("ui.orch.studio")}
      </main>
    </div>
    <footer className={shellStatusBarClassName()}>
      <span className="text-text">
        <b className="font-semibold">{t("ui.live")}</b>
      </span>
      <span className="mx-3 h-3 w-px bg-line-2" aria-hidden />
      <span>main</span>
      <span className="ml-auto font-mono text-faint">orch 2.12.0</span>
    </footer>
  </div>
);

export default { title: "Design system/Shell preview" };
