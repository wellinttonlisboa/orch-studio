import type { ReactNode } from "react";
import type { Project } from "../../domain/project.ts";
import { DsIcon, type DsIconName } from "../../shared/ui/icons/index.ts";
import { useChromeStore } from "../chrome-store.ts";
import { t } from "../i18n/index.ts";
import { href, Link } from "../router/index.ts";

function MoreRow({ to, icon, label, onClick }: { icon: DsIconName; label: string; to?: string; onClick?: () => void }) {
  const className =
    "mobile-more-row mobile-touch flex min-h-11 w-full items-center gap-3 border-b border-line px-3 py-2 text-left text-[14.5px] font-semibold text-text-2 last:border-b-0";
  const inner = (
    <>
      <DsIcon name={icon} size={18} className="shrink-0 text-muted" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <DsIcon name="arrow" size={16} className="shrink-0 text-faint" aria-hidden />
    </>
  );
  if (to) {
    return (
      <Link to={to} className={className}>
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" className={className} onClick={onClick}>
      {inner}
    </button>
  );
}

function Group({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-[12.5px] font-medium text-muted">{title}</h2>
      {sub && <p className="mb-2 truncate text-[13px] font-semibold text-text">{sub}</p>}
      <div className="overflow-hidden rounded-[14px] border border-line bg-panel">{children}</div>
    </section>
  );
}

export function MoreMobilePage({ project }: { project: Project | null }) {
  const openSettings = useChromeStore((s) => s.openSettings);
  const pid = project?.id ?? null;

  return (
    <div className="more-mobile flex flex-col gap-4 px-4 pb-8 pt-3 lg:hidden" data-testid="more-mobile">
      <div>
        <h1 className="m-0 text-[20px] font-bold text-text">{t("ui.shell.more")}</h1>
        <p className="mt-1 text-[13px] text-muted">{t("ui.shell.more.sub")}</p>
      </div>

      {pid && project && (
        <Group title={t("ui.shell.section.project")} sub={project.name}>
          <MoreRow icon="chat" label={t("ui.sessions.with.the.agent")} to={href.sessions(pid)} />
          <MoreRow icon="book" label={t("ui.project.knowledge")} to={href.knowledge(pid)} />
          <MoreRow icon="branch" label={t("ui.project.files")} to={href.files(pid)} />
          <MoreRow icon="pulse" label={t("ui.project.health")} to={href.doctor(pid)} />
        </Group>
      )}

      <Group title={t("ui.shell.section.general")}>
        <MoreRow icon="folder" label={t("ui.projects")} to={href.projects()} />
        <MoreRow icon="bell" label={t("ui.notifications")} to={href.notifications()} />
        <MoreRow icon="term" label={t("ui.terminal")} to={href.terminal()} />
        <MoreRow icon="gear" label={t("ui.settings")} onClick={() => openSettings("ui")} />
      </Group>
    </div>
  );
}
