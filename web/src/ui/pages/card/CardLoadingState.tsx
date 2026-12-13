import { Skeleton } from "../../../shared/ui/ds/skeleton.tsx";

export function CardLoadingState({ cardId }: { cardId: string }) {
  return (
    <div className="card-page card-page--loading" aria-busy="true" aria-label={cardId}>
      <div className="card-head">
        <div className="flex flex-col gap-2">
          <Skeleton h={14} w={260} />
          <Skeleton h={30} w={340} />
        </div>
        <Skeleton h={36} w={420} className="mt-2" />
        <div className="card-journey-grid mt-3" style={{ gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}>
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} h={60} r={12} />
          ))}
        </div>
      </div>
      <div className="card-page-body">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_320px]">
          <Skeleton h={320} r={16} />
          <Skeleton h={320} r={16} />
        </div>
      </div>
    </div>
  );
}
