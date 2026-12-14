import {
  shellRailTipClassName,
  shellRailTipSubClassName,
  shellRailTipTitleClassName,
} from "../../shared/ui/ds/shell-chrome.tsx";

/** Tooltip shown beside a rail icon on hover or keyboard focus. */
export function RailTip({ label, sub }: { label: string; sub?: string }) {
  return (
    <span className={shellRailTipClassName()} role="tooltip">
      <b className={shellRailTipTitleClassName()}>{label}</b>
      {sub && <span className={shellRailTipSubClassName()}>{sub}</span>}
    </span>
  );
}
