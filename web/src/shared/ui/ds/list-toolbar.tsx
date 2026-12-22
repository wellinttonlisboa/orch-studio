import type { ReactNode } from "react";
import { cn } from "../../lib/cn.ts";

/**
 * The one toolbar of a list page, a single row under the `PageHead`: search and filters grouped on the left
 * (`filters`, 8px apart), and one view or group menu button on the right (`view`, a `ViewMenu`). The right side is the
 * only control that sits at the far end, and only because it changes how the list is shown, not what is in it.
 * Controls are 36px high (44px on touch) with a 10px radius. On a phone the groups stack: filters first, then the menu.
 */
export function ListToolbar({
  filters,
  view,
  label,
  className,
}: {
  filters?: ReactNode;
  view?: ReactNode;
  /** Accessible name of the toolbar, when the page has more than one. */
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "grid w-full grid-cols-1 gap-2 max-md:items-stretch md:grid-cols-[minmax(0,1fr)_auto] md:items-center",
        className,
      )}
      data-list-toolbar=""
    >
      {filters ? (
        <div
          className="flex min-w-0 items-center gap-2 overflow-x-auto max-md:flex-col max-md:items-stretch max-md:overflow-visible md:flex-nowrap md:[scrollbar-width:thin] [&>*]:shrink-0 [&_[data-seg-group]]:max-w-none"
          data-list-toolbar-filters=""
        >
          {filters}
        </div>
      ) : null}
      {view ? <div className="flex shrink-0 items-center justify-end gap-2 max-md:justify-stretch">{view}</div> : null}
    </div>
  );
}
