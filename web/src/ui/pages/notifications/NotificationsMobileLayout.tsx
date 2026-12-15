import { useState, type ReactNode } from "react";
import {
  notificationSections,
  type NotificationSection,
  type NotificationFilter,
  type NotificationGroup,
  type NotificationItem,
} from "../../../domain/notifications.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { Count } from "../../../shared/ui/ds/count.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { NotificationRow } from "../../../shared/ui/ds/notification-row.tsx";
import { ListSummaryRow } from "../../../shared/ui/ds/list-summary-row.tsx";
import { ListToolbar } from "../../../shared/ui/ds/list-toolbar.tsx";
import { ViewMenu } from "../../../shared/ui/ds/view-menu.tsx";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";
import { SwipeTabs } from "../../../shared/ui/primitives/swipe-tabs.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { LegendButton } from "../../../shared/ui/ds/legend-button.tsx";
import { useViewportTier } from "../../shell/viewport.ts";
import { t } from "../../i18n/index.ts";
import { NOTIFICATION_LEGEND } from "./constants.ts";
import { LoadMoreButton } from "./NotificationsPage.tsx";
import { useNotificationsList } from "./useNotificationsList.ts";

export type NotificationsMobileLayoutProps = {
  unread: number;
  counts: { all: number; unread: number; needsYou: number };
  filter: NotificationFilter;
  setFilter: (f: NotificationFilter) => void;
  group: NotificationGroup;
  setGroup: (g: NotificationGroup) => void;
  onMarkRead: (body: { id?: string; all?: boolean }) => void;
  markPending: boolean;
  onOpenItem: (item: NotificationItem) => void;
};

function stripeTone(kind: NotificationItem["kind"]) {
  return STATUS_TONE[kind === "ok" ? "ok" : kind === "bad" ? "bad" : "you"];
}

function NotificationGroups({
  groups,
  groupBy,
  selectedId,
  onRowPress,
}: {
  groups: NotificationSection[];
  groupBy: NotificationGroup;
  selectedId: string | null;
  onRowPress: (item: NotificationItem) => void;
}) {
  return (
    <>
      {groups.map((section) => (
        <section key={section.key} className="notif-group">
          <div className="notif-group-head">
            {groupBy === "project" ? <DsIcon name="folder" size={16} className="text-muted" /> : null}
            <b className="text-[12.5px] font-semibold text-text-2">{section.label}</b>
            <Count n={section.total} />
          </div>
          <div className="flex flex-col gap-0.5 overflow-hidden rounded-[10px] border border-line bg-panel p-1.5">
            {section.items.map((n) => (
              <NotificationRow
                key={n.id}
                item={n}
                showReadAction={false}
                className={selectedId === n.id ? "bg-white/[0.05]" : undefined}
                onOpen={() => onRowPress(n)}
              />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

function NotificationDetailPane({
  item,
  onOpen,
  onMarkRead,
  markPending,
}: {
  item: NotificationItem | null;
  onOpen: () => void;
  onMarkRead: () => void;
  markPending: boolean;
}) {
  if (!item) {
    return (
      <div className="notif-mobile-detail-empty grid flex-1 place-items-center rounded-2xl border border-line bg-panel p-6 text-center text-[13px] text-muted">
        {t("ui.select.notification.preview")}
      </div>
    );
  }
  const tone = stripeTone(item.kind);
  return (
    <div
      className="notif-mobile-detail flex w-[min(100%,360px)] shrink-0 flex-col gap-4"
      data-testid="notif-mobile-detail"
    >
      <div className="rounded-2xl border border-line bg-panel p-4" style={{ boxShadow: `inset 4px 0 0 ${tone.dot}` }}>
        <div className="flex items-center gap-2 text-[13px] font-semibold text-text">
          {item.card ? <span className="font-mono text-xs text-muted">{item.card}</span> : null}
          <span className="truncate">{item.title}</span>
        </div>
        <p className="mt-2 text-[13px] leading-snug text-text-2">{item.text}</p>
        <p className="mt-2 text-[12px] text-faint">
          {item.projectName}
          {item.type ? ` · ${item.type}` : ""}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Button variant="primary" size={36} className="mobile-touch min-h-11 w-full" onClick={onOpen}>
          {t("ui.open.card")}
        </Button>
        {item.unread ? (
          <Button
            variant="neutral"
            size={36}
            className="mobile-touch min-h-11 w-full"
            icon="check"
            disabled={markPending}
            onClick={onMarkRead}
          >
            {t("ui.mark.notification.as.read")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function MobileFilterPanel({
  filter,
  totalAll,
  group,
  summaryRow,
  selectedId,
  onRowPress,
  onShowAll,
}: {
  filter: NotificationFilter;
  totalAll: number;
  group: NotificationGroup;
  summaryRow: ReactNode;
  selectedId: string | null;
  onRowPress: (item: NotificationItem) => void;
  onShowAll: () => void;
}) {
  const list = useNotificationsList(filter, group);
  const wrap = (content: ReactNode) => <div className="notif-mobile-panel flex flex-col gap-3">{content}</div>;
  if (!list.summary) {
    if (list.query.isError) {
      const msg = list.query.error instanceof Error ? list.query.error.message : String(list.query.error);
      return wrap(<EmptyState icon="alert" title={t("ui.could.not.load.notifications")} text={msg} />);
    }
    return wrap(<div className="h-[220px] rounded-[10px] border border-line bg-panel" aria-busy="true" />);
  }
  if (list.items.length === 0) {
    return wrap(
      <>
        {summaryRow}
        <EmptyState
          icon="inbox"
          title={totalAll === 0 ? t("ui.all.caught.up") : t("ui.nothing.in.this.filter")}
          text={totalAll === 0 ? t("ui.nothing.needs.your.decision.when.an") : t("ui.change.the.filter.to.see.the")}
        >
          {totalAll > 0 && filter !== "all" ? (
            <Button variant="primary" size={36} onClick={onShowAll}>
              {t("ui.view.all")}
            </Button>
          ) : null}
        </EmptyState>
      </>,
    );
  }
  return wrap(
    <>
      {summaryRow}
      <NotificationGroups
        groups={notificationSections(list.items, list.summary.groups, group)}
        groupBy={group}
        selectedId={selectedId}
        onRowPress={onRowPress}
      />
      <LoadMoreButton hasMore={list.hasMore} loading={list.loadingMore} onClick={list.loadMore} />
    </>,
  );
}

export function NotificationsMobileLayout(props: NotificationsMobileLayoutProps) {
  const tier = useViewportTier();
  const [selected, setSelected] = useState<NotificationItem | null>(null);

  const groupLabel = props.group === "project" ? t("ui.project.3") : t("ui.date");

  const onRowPress = (item: NotificationItem) => {
    if (tier === "tablet") setSelected(item);
    else props.onOpenItem(item);
  };

  const summaryRow =
    props.unread > 0 ? (
      <ListSummaryRow
        summary={t("ui.unread.summary", { n: props.unread })}
        actionLabel={t("ui.mark.all.as.read")}
        actionIcon="checkall"
        busy={props.markPending}
        onAction={() => props.onMarkRead({ all: true })}
      />
    ) : null;

  const panel = (f: NotificationFilter) => (
    <MobileFilterPanel
      filter={f}
      totalAll={props.counts.all}
      group={props.group}
      summaryRow={summaryRow}
      selectedId={selected?.id ?? null}
      onRowPress={onRowPress}
      onShowAll={() => props.setFilter("all")}
    />
  );

  const filterTabs = (
    <SwipeTabs
      label={t("ui.notifications")}
      value={props.filter}
      onChange={(k) => props.setFilter(k as NotificationFilter)}
      stretch
      mobileShell
      items={[
        { key: "all", label: t("ui.all.3"), count: props.counts.all, tone: "agent", panel: panel("all") },
        { key: "unread", label: t("ui.unread"), count: props.counts.unread, tone: "agent", panel: panel("unread") },
        {
          key: "needsYou",
          label: t("ui.needs.you"),
          count: props.counts.needsYou,
          tone: "you",
          panel: panel("needsYou"),
        },
      ]}
    />
  );

  return (
    <div
      className="notif-mobile flex min-h-0 flex-1 flex-col gap-3 px-4 pb-24 pt-3 lg:hidden"
      data-testid="notif-mobile"
    >
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-start gap-2">
          <div className="min-w-0 flex-1 max-md:sr-only">
            <h1 className="m-0 text-[20px] font-bold text-text">{t("ui.notifications")}</h1>
            <p className="mt-0.5 text-[13px] text-muted">{t("ui.what.agents.need.from.you.and")}</p>
          </div>
          <LegendButton
            items={NOTIFICATION_LEGEND}
            title={t("ui.color.legend")}
            foot={t("ui.notifications.legend.foot")}
          />
        </div>
      </div>

      <ListToolbar
        view={
          <ViewMenu<NotificationGroup>
            label={t("ui.group.by")}
            triggerLabel={t("ui.group.value", { value: groupLabel })}
            value={props.group}
            onChange={props.setGroup}
            items={[
              { k: "date", label: t("ui.date"), icon: "calendar" },
              { k: "project", label: t("ui.project.3"), icon: "folder" },
            ]}
          />
        }
      />

      <div className="notif-mobile-tabs min-h-0 flex-1">
        {tier === "tablet" ? (
          <div className="notif-mobile--tablet flex min-h-0 flex-1 gap-4">
            <div className="notif-mobile-tablet-list min-w-0 flex-1">{filterTabs}</div>
            <NotificationDetailPane
              item={selected}
              onOpen={() => selected && props.onOpenItem(selected)}
              onMarkRead={() => selected && props.onMarkRead({ id: selected.id })}
              markPending={props.markPending}
            />
          </div>
        ) : (
          filterTabs
        )}
      </div>
    </div>
  );
}
