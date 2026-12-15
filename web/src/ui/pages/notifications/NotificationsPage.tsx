import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  filterNotifications,
  groupNotifications,
  type NotificationFilter,
  type NotificationGroup,
} from "../../../domain/notifications.ts";
import { notificationsQueryOptions } from "../../../infrastructure/query/options.ts";
import { queryKeys } from "../../../infrastructure/query/keys.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { Count } from "../../../shared/ui/ds/count.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { NotificationRow } from "../../../shared/ui/ds/notification-row.tsx";
import { ListSummaryRow } from "../../../shared/ui/ds/list-summary-row.tsx";
import { ListToolbar } from "../../../shared/ui/ds/list-toolbar.tsx";
import { PageHead } from "../../../shared/ui/ds/page-head.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { ViewMenu } from "../../../shared/ui/ds/view-menu.tsx";
import { Skeleton } from "../../../shared/ui/ds/skeleton.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { useStudio } from "../../context.tsx";
import { t } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";
import { NotificationsMobileLayout } from "./NotificationsMobileLayout.tsx";

export function NotificationsPage({
  initialFilter = "todas",
  initialGroup = "data",
}: {
  initialFilter?: NotificationFilter;
  initialGroup?: NotificationGroup;
} = {}) {
  const studio = useStudio();
  const qc = useQueryClient();
  const q = useQuery({ ...notificationsQueryOptions(studio.api) });
  const [filter, setFilter] = useState<NotificationFilter>(initialFilter);
  const [group, setGroup] = useState<NotificationGroup>(initialGroup);

  const mark = useMutation({
    mutationFn: (body: { id?: string; all?: boolean }) => studio.api.markNotificationsRead(body),
    onSuccess: (data) => qc.setQueryData(queryKeys.notifications, data),
  });

  const mobileLoading = (
    <div className="notif-page notif-page--loading px-4 pt-3 lg:hidden">
      <Skeleton className="h-10 w-[280px] rounded-lg" />
      <Skeleton className="h-11 w-full rounded-[10px]" />
      <Skeleton className="h-[220px] rounded-2xl" />
    </div>
  );

  const mobileError = (msg: string) => (
    <div className="notif-page px-4 pt-3 lg:hidden">
      <EmptyState icon="alert" title={t("ui.could.not.load.notifications")} text={msg}>
        <Button variant="primary" size={36} onClick={() => void q.refetch()}>
          {t("ui.try.again")}
        </Button>
      </EmptyState>
    </div>
  );

  if (q.isError) {
    const msg = q.error instanceof Error ? q.error.message : String(q.error);
    return (
      <>
        {mobileError(msg)}
        <div className="notif-page hidden lg:block" data-testid="notif-desktop">
          <EmptyState icon="alert" title={t("ui.could.not.load.notifications")} text={msg}>
            <Button variant="primary" size={36} onClick={() => void q.refetch()}>
              {t("ui.try.again")}
            </Button>
          </EmptyState>
        </div>
      </>
    );
  }

  if (q.isLoading && !q.data) {
    return (
      <>
        {mobileLoading}
        <div className="notif-page notif-page--loading hidden lg:block">
          <Skeleton className="h-10 w-[280px] rounded-lg" />
          <Skeleton className="h-9 w-full max-w-xl rounded-[10px]" />
          <Skeleton className="h-5 w-28 rounded-md" />
          <Skeleton className="h-[220px] rounded-2xl" />
          <Skeleton className="h-5 w-28 rounded-md" />
          <Skeleton className="h-[140px] rounded-2xl" />
        </div>
      </>
    );
  }

  const data = q.data;
  if (!data) return null;

  const all = data.items;
  const shown = filterNotifications(all, filter);
  const groups = groupNotifications(shown, group);
  const unread = data.unread;
  const voceCount = all.filter((n) => n.kind === "you").length;
  const groupLabel = group === "projeto" ? t("ui.project.3") : t("ui.date");

  const openItem = (item: (typeof all)[number]) => {
    void mark.mutateAsync({ id: item.id }).then(() => {
      navigate(item.href.startsWith("/") ? item.href : href.home(item.pid));
    });
  };

  return (
    <>
      <NotificationsMobileLayout
        items={all}
        unread={unread}
        filter={filter}
        setFilter={setFilter}
        group={group}
        setGroup={setGroup}
        markPending={mark.isPending}
        onMarkRead={(body) => void mark.mutate(body)}
        onOpenItem={openItem}
      />

      <div className="notif-page hidden lg:block" data-testid="notif-desktop">
        <PageHead title={t("ui.notifications")} sub={t("ui.what.agents.need.from.you.and")} />

        <ListToolbar
          filters={
            <SegGroup<NotificationFilter>
              label={t("ui.show")}
              value={filter}
              onChange={setFilter}
              items={[
                { k: "todas", label: t("ui.all.3"), count: all.length, tone: "status" },
                { k: "naolidas", label: t("ui.unread"), count: unread, tone: "status" },
                { k: "voce", label: t("ui.needs.you"), count: voceCount, tone: "needs" },
              ]}
            />
          }
          view={
            <ViewMenu<NotificationGroup>
              label={t("ui.group.by")}
              triggerLabel={t("ui.group.value", { value: groupLabel })}
              value={group}
              onChange={setGroup}
              items={[
                { k: "data", label: t("ui.date"), icon: "calendar" },
                { k: "projeto", label: t("ui.project.3"), icon: "folder" },
              ]}
            />
          }
        />

        {unread > 0 ? (
          <ListSummaryRow
            summary={t("ui.unread.summary", { n: unread })}
            actionLabel={t("ui.mark.all.as.read")}
            actionIcon="checkall"
            busy={mark.isPending}
            onAction={() => void mark.mutate({ all: true })}
          />
        ) : null}

        {shown.length === 0 ? (
          <EmptyState
            icon="inbox"
            title={all.length === 0 ? t("ui.all.caught.up") : t("ui.nothing.in.this.filter")}
            text={all.length === 0 ? t("ui.nothing.needs.your.decision.when.an") : t("ui.change.the.filter.to.see.the")}
          >
            {all.length > 0 ? (
              <Button variant="primary" size={36} onClick={() => setFilter("todas")}>
                {t("ui.view.all")}
              </Button>
            ) : null}
          </EmptyState>
        ) : (
          groups.map(([label, rows]) => (
            <section key={label} className="notif-group">
              <div className="notif-group-head">
                {group === "projeto" ? <DsIcon name="folder" size={16} className="text-muted" /> : null}
                <b className="text-[12.5px] font-semibold text-text-2">{label}</b>
                <Count n={rows.length} />
              </div>
              <div className="flex flex-col gap-0.5 overflow-hidden rounded-[10px] border border-line bg-panel p-1.5">
                {rows.map((n) => (
                  <NotificationRow
                    key={n.id}
                    item={n}
                    onRead={() => void mark.mutate({ id: n.id })}
                    onOpen={() => openItem(n)}
                  />
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </>
  );
}
