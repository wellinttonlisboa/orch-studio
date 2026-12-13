import { useState } from "react";
import {
  filterNotifications,
  groupNotifications,
  type NotificationFilter,
  type NotificationGroup,
  type NotificationItem,
} from "../../../domain/notifications.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { Count } from "../../../shared/ui/ds/count.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { NotificationRow } from "../../../shared/ui/ds/notification-row.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";
import { Sheet } from "../../../shared/ui/primitives/sheet.tsx";
import { SwipeTabs } from "../../../shared/ui/primitives/swipe-tabs.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { useViewportTier } from "../../shell/viewport.ts";
import { t } from "../../i18n/index.ts";

export type NotificationsMobileLayoutProps = {
  items: NotificationItem[];
  unread: number;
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
  groups: [string, NotificationItem[]][];
  groupBy: NotificationGroup;
  selectedId: string | null;
  onRowPress: (item: NotificationItem) => void;
}) {
  return (
    <>
      {groups.map(([label, rows]) => (
        <section key={label} className="notif-group">
          <div className="notif-group-head">
            {groupBy === "projeto" ? <DsIcon name="folder" size={14} className="text-muted" /> : null}
            <b className="text-[12.5px] font-semibold text-text-2">{label}</b>
            <Count n={rows.length} />
          </div>
          <div className="flex flex-col gap-0.5 overflow-hidden rounded-2xl border border-line bg-panel p-1.5">
            {rows.map((n) => (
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

export function NotificationsMobileLayout(props: NotificationsMobileLayoutProps) {
  const tier = useViewportTier();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [actionItem, setActionItem] = useState<NotificationItem | null>(null);
  const [selected, setSelected] = useState<NotificationItem | null>(null);

  const all = props.items;
  const voceCount = all.filter((n) => n.kind === "you").length;

  const onRowPress = (item: NotificationItem) => {
    if (tier === "tablet") setSelected(item);
    else setActionItem(item);
  };

  const panel = (f: NotificationFilter) => {
    const shown = filterNotifications(all, f);
    if (shown.length === 0) {
      return (
        <EmptyState
          icon="inbox"
          title={all.length === 0 ? t("ui.all.caught.up") : t("ui.nothing.in.this.filter")}
          text={all.length === 0 ? t("ui.nothing.needs.your.decision.when.an") : t("ui.change.the.filter.to.see.the")}
        >
          {all.length > 0 && f !== "todas" ? (
            <Button variant="primary" size={36} onClick={() => props.setFilter("todas")}>
              {t("ui.view.all")}
            </Button>
          ) : null}
        </EmptyState>
      );
    }
    const groups = groupNotifications(shown, props.group);
    return (
      <NotificationGroups
        groups={groups}
        groupBy={props.group}
        selectedId={selected?.id ?? null}
        onRowPress={onRowPress}
      />
    );
  };

  const filterTabs = (
    <SwipeTabs
      label={t("ui.notifications")}
      value={props.filter}
      onChange={(k) => props.setFilter(k as NotificationFilter)}
      stretch
      mobileShell
      items={[
        { key: "todas", label: t("ui.all.3"), count: all.length, tone: "agent", panel: panel("todas") },
        { key: "naolidas", label: t("ui.unread"), count: props.unread, tone: "bad", panel: panel("naolidas") },
        { key: "voce", label: t("ui.needs.you"), count: voceCount, tone: "you", panel: panel("voce") },
      ]}
    />
  );

  const filtersLabel = props.group !== "data" ? t("ui.filters.active", { n: 1 }) : t("ui.filters.and.actions");

  return (
    <div className="notif-mobile flex flex-col gap-3 px-4 pb-24 pt-3 lg:hidden" data-testid="notif-mobile">
      <div className="flex flex-col gap-1 md:sr-only">
        <h1 className="m-0 text-[20px] font-bold text-text">{t("ui.notifications")}</h1>
        <p className="text-[13px] text-muted">{t("ui.what.agents.need.from.you.and")}</p>
      </div>

      <Button
        variant="neutral"
        size={36}
        className="mobile-touch w-full min-h-11 border-line-2"
        icon="search"
        onClick={() => setSheetOpen(true)}
      >
        {filtersLabel}
      </Button>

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

      <Sheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title={t("ui.filters.and.actions")}
        subtitle={t("ui.notifications")}
        icon={<DsIcon name="bell" size={18} />}
        footer={
          <Button
            variant="primary"
            size={36}
            className="mobile-touch min-h-11 w-full"
            onClick={() => setSheetOpen(false)}
          >
            {t("ui.done.5")}
          </Button>
        }
      >
        <div className="flex flex-col gap-4 px-4 py-2">
          <SegGroup<NotificationGroup>
            label={t("ui.group.by")}
            value={props.group}
            onChange={props.setGroup}
            items={[
              { k: "data", label: t("ui.date"), icon: <DsIcon name="calendar" size={14} /> },
              { k: "projeto", label: t("ui.project.3"), icon: <DsIcon name="folder" size={14} /> },
            ]}
          />
          <Button
            variant="neutral"
            size={36}
            className="mobile-touch min-h-11 w-full"
            icon="checkall"
            disabled={props.unread === 0 || props.markPending}
            onClick={() => {
              props.onMarkRead({ all: true });
              setSheetOpen(false);
            }}
          >
            {t("ui.mark.all.as.read")}
          </Button>
        </div>
      </Sheet>

      <Sheet
        open={!!actionItem}
        onOpenChange={(o) => !o && setActionItem(null)}
        title={actionItem?.title ?? t("ui.notifications")}
        subtitle={actionItem?.projectName}
        footer={
          <div className="flex w-full flex-col gap-2 px-4 pb-2">
            <Button
              variant="primary"
              size={36}
              className="mobile-touch min-h-11 w-full"
              onClick={() => {
                if (actionItem) props.onOpenItem(actionItem);
                setActionItem(null);
              }}
            >
              {t("ui.open.card")}
            </Button>
            {actionItem?.unread ? (
              <Button
                variant="neutral"
                size={36}
                className="mobile-touch min-h-11 w-full"
                icon="check"
                disabled={props.markPending}
                onClick={() => {
                  if (actionItem) props.onMarkRead({ id: actionItem.id });
                  setActionItem(null);
                }}
              >
                {t("ui.mark.notification.as.read")}
              </Button>
            ) : null}
          </div>
        }
      >
        {actionItem ? <p className="px-4 py-2 text-[13px] text-text-2">{actionItem.text}</p> : null}
      </Sheet>
    </div>
  );
}
