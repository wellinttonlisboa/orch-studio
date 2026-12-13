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
import { PageHead } from "../../../shared/ui/ds/page-head.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { Skeleton } from "../../../shared/ui/ds/skeleton.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { useStudio } from "../../context.tsx";
import { t as tr } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";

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

  if (q.isError) {
    const msg = q.error instanceof Error ? q.error.message : String(q.error);
    return (
      <div className="notif-page">
        <EmptyState icon="alert" title={tr("Não foi possível carregar as notificações")} text={msg}>
          <Button variant="primary" size={36} onClick={() => void q.refetch()}>
            {tr("Tentar de novo")}
          </Button>
        </EmptyState>
      </div>
    );
  }

  if (q.isLoading && !q.data) {
    return (
      <div className="notif-page notif-page--loading">
        <Skeleton className="h-10 w-[280px] rounded-lg" />
        <Skeleton className="h-9 w-full max-w-xl rounded-[10px]" />
        <Skeleton className="h-5 w-28 rounded-md" />
        <Skeleton className="h-[220px] rounded-2xl" />
        <Skeleton className="h-5 w-28 rounded-md" />
        <Skeleton className="h-[140px] rounded-2xl" />
      </div>
    );
  }

  const data = q.data;
  if (!data) return null;

  const all = data.items;
  const shown = filterNotifications(all, filter);
  const groups = groupNotifications(shown, group);
  const unread = data.unread;
  const voceCount = all.filter((n) => n.kind === "you").length;

  const openItem = (item: (typeof all)[number]) => {
    void mark.mutateAsync({ id: item.id }).then(() => {
      navigate(item.href.startsWith("/") ? item.href : href.home(item.pid));
    });
  };

  return (
    <div className="notif-page">
      <PageHead
        title={tr("Notificações")}
        sub={tr("O que os agentes pedem de você e o que parou, em todos os projetos.")}
      >
        <Button
          variant="neutral"
          size={36}
          icon="checkall"
          disabled={unread === 0 || mark.isPending}
          onClick={() => void mark.mutate({ all: true })}
        >
          {tr("Marcar todas como lidas")}
        </Button>
      </PageHead>

      <div className="notif-toolbar">
        <SegGroup<NotificationFilter>
          label={tr("Mostrar")}
          value={filter}
          onChange={setFilter}
          items={[
            { k: "todas", label: tr("Todas"), count: all.length },
            { k: "naolidas", label: tr("Não lidas"), count: unread },
            { k: "voce", label: tr("Precisa de você"), count: voceCount, bar: "#f5a524" },
          ]}
        />
        <span className="flex-1" />
        <SegGroup<NotificationGroup>
          label={tr("Agrupar por")}
          value={group}
          onChange={setGroup}
          items={[
            { k: "data", label: tr("Data"), icon: <DsIcon name="calendar" size={14} /> },
            { k: "projeto", label: tr("Projeto"), icon: <DsIcon name="folder" size={14} /> },
          ]}
        />
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon="inbox"
          title={all.length === 0 ? tr("Tudo em dia") : tr("Nada neste filtro")}
          text={
            all.length === 0
              ? tr(
                  "Nenhuma decisão esperando você. Quando um agente precisar de você ou um card parar, aparece aqui e no sino.",
                )
              : tr("Troque o filtro para ver as outras notificações.")
          }
        >
          {all.length > 0 ? (
            <Button variant="primary" size={36} onClick={() => setFilter("todas")}>
              {tr("Ver todas")}
            </Button>
          ) : null}
        </EmptyState>
      ) : (
        groups.map(([label, rows]) => (
          <section key={label} className="notif-group">
            <div className="notif-group-head">
              {group === "projeto" ? <DsIcon name="folder" size={14} className="text-muted" /> : null}
              <b className="text-[12.5px] font-semibold text-text-2">{label}</b>
              <Count n={rows.length} />
            </div>
            <div className="flex flex-col gap-0.5 overflow-hidden rounded-2xl border border-line bg-panel p-1.5">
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
  );
}
