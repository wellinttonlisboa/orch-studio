import type { CardListParams, KanbanColumnDef } from "../../../domain/kanban.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { Skeleton } from "../../../shared/ui/ds/skeleton.tsx";
import { DsIcon, type DsIconName } from "../../../shared/ui/icons/index.ts";
import { CARD_LIST_PAGE_SIZE } from "../../../infrastructure/query/options.ts";
import { t, type I18nKey } from "../../i18n/index.ts";
import { KanbanCard } from "./KanbanCard.tsx";
import { useCardList } from "./use-card-list.ts";

export const KANBAN_COLUMN_ICON: Record<string, DsIconName> = {
  bot: "bot",
  hand: "hand",
  play: "play",
  target: "target",
  check: "check",
  sparkle: "sparkle",
  bug: "bug",
  zap: "bolt",
};

export function kanbanColumnLabel(title: string): string {
  return title.startsWith("ui.") ? t(title as I18nKey) : title;
}

export type KanbanFilterParams = Omit<CardListParams, "page" | "pageSize" | "column">;

/** The "Show more" button under a list that has another page on the server. */
export function ShowMore({ onClick, busy, className }: { onClick: () => void; busy: boolean; className?: string }) {
  return (
    <Button
      variant="neutral"
      size={36}
      className={className ?? "mobile-touch w-full justify-center"}
      aria-busy={busy || undefined}
      onClick={() => {
        if (!busy) onClick();
      }}
    >
      {t("ui.show.more")}
    </Button>
  );
}

/** The cards of one column of the board: its own page of the list, asked from the API with the page filters. */
export function KanbanColumnCards({
  pid,
  col,
  filters,
  created,
  developerName,
  mobile,
}: {
  pid: string;
  col: KanbanColumnDef;
  filters: KanbanFilterParams;
  created: string | null;
  developerName: (email: string) => string;
  mobile?: boolean;
}) {
  const list = useCardList(pid, { ...filters, column: String(col.key), pageSize: CARD_LIST_PAGE_SIZE });
  if (list.loading) return <Skeleton h={96} r={14} />;
  if (list.items.length === 0) {
    return mobile ? (
      <div className="kanban-mobile-col-empty">
        <span className="kanban-mobile-col-empty-icon" aria-hidden>
          <DsIcon name={KANBAN_COLUMN_ICON[col.icon] ?? "card"} size={20} />
        </span>
        <span className="text-[13px] text-muted">{kanbanColumnLabel(col.empty)}</span>
      </div>
    ) : (
      <div className="kanban-col-empty">
        <span className="kanban-col-empty-icon">
          <DsIcon name={KANBAN_COLUMN_ICON[col.icon] ?? "card"} size={16} />
        </span>
        <span>{kanbanColumnLabel(col.empty)}</span>
      </div>
    );
  }
  return (
    <div
      className={mobile ? "kanban-mobile-cards" : "contents"}
      data-testid={mobile ? "kanban-mobile-cards" : undefined}
    >
      {list.items.map((c) => (
        <KanbanCard
          key={c.id}
          pid={pid}
          card={c}
          fresh={c.id === created}
          ownerLabel={developerName(c.owner || c.facts.createdBy)}
        />
      ))}
      {list.hasMore && (
        <ShowMore onClick={list.loadMore} busy={list.loadingMore} className="mobile-touch w-full justify-center" />
      )}
    </div>
  );
}
