import { TopActions } from "../src/shared/ui/ds/top-actions.tsx";
import { DsIcon, OrchMark } from "../src/shared/ui/icons/index.ts";
import { Kbd } from "../src/shared/ui/ds/kbd.tsx";

/** Pré-visualização estática do shell (barra 64 px + rail) para documentação do PR. */
export const ShellPreview = () => (
  <div className="flex h-[720px] w-full max-w-[1200px] overflow-hidden rounded-2xl border border-line bg-bg text-text shadow-[0_24px_60px_-12px_#000c]">
    <nav
      className="rail flex w-[76px] shrink-0 flex-col items-center gap-2 border-r border-line bg-rail py-4"
      aria-label="Rail"
    >
      <span className="shell-rail-mark on mb-1">
        <OrchMark size={36} />
      </span>
      <span className="h-px w-8 bg-line-2" aria-hidden />
      <span className="shell-rail-mark on flex size-9 items-center justify-center rounded-[11px] bg-gradient-to-br from-violet to-violet-2 text-white">
        <DsIcon name="folder" size={21} />
      </span>
      <span className="shell-rail-mark flex size-9 items-center justify-center rounded-[11px] text-faint">
        <DsIcon name="home" size={21} />
      </span>
      <span className="shell-rail-mark flex size-9 items-center justify-center rounded-[11px] text-faint">
        <DsIcon name="flag" size={21} />
      </span>
      <div className="flex-1" />
      <span className="shell-rail-mark relative flex size-9 items-center justify-center rounded-[11px] text-faint">
        <DsIcon name="term" size={21} />
        <span className="absolute -right-1 -top-1 grid min-h-4 min-w-4 place-items-center rounded-lg bg-agent px-1 text-[10px] font-bold text-bg">
          2
        </span>
      </span>
      <span className="shell-rail-mark flex size-9 items-center justify-center rounded-[11px] text-faint">
        <DsIcon name="update" size={21} />
      </span>
    </nav>
    <div className="flex min-w-0 flex-1 flex-col">
      <header className="shell-topbar shrink-0" role="banner">
        <div className="shell-topbar-left">
          <span className="-ml-3 inline-flex items-center gap-2.5">
            <OrchMark size={36} />
            <img src="/orch-logo.png" alt="ui.orch.studio" className="h-5 w-auto" />
          </span>
          <span className="mx-1 h-5 w-px bg-line-2" aria-hidden />
          <button type="button" className="shell-topbar-tab on inline-flex items-center gap-2">
            <span className="grid size-6 place-items-center rounded-md bg-violet-2 text-[10px] font-bold text-white">
              OD
            </span>
            orch-demo
            <DsIcon name="chevdown" size={14} />
          </button>
          <button type="button" className="shell-topbar-tab on">
            <DsIcon name="home" size={14} />
            Início
          </button>
        </div>
        <div className="shell-topbar-center">
          <button type="button" className="shell-topbar-search">
            <DsIcon name="search" size={16} />
            <span className="shell-topbar-search-text">Buscar card, arquivo ou ação</span>
            <Kbd className="shell-topbar-kbd ml-auto">⌘K</Kbd>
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
      <main className="flex flex-1 items-center justify-center bg-gradient-to-b from-transparent to-panel/40 p-8 text-faint">
        Conteúdo das telas atuais (sem troca neste PR)
      </main>
      <footer className="mx-5 mb-3 flex h-11 shrink-0 items-center gap-2 rounded-xl border border-line bg-statusbar px-3.5 text-[12.5px] text-faint">
        <span className="text-text">
          <b className="font-semibold">ao vivo</b>
        </span>
        <span className="h-4 w-px bg-line-2" />
        <span>main</span>
      </footer>
    </div>
  </div>
);

export default { title: "Design system/Shell preview" };
