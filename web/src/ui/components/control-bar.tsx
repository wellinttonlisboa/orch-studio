import type { ReactNode } from "react";

/** Duas fileiras compartilhadas entre a home e o quadro do projeto (filtros + situação). */
export function ControlBar({ filterRow, situationRow }: { filterRow: ReactNode; situationRow: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">{filterRow}</div>
      <div className="flex flex-wrap items-center gap-2">{situationRow}</div>
    </div>
  );
}
