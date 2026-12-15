import { t } from "../../../ui/i18n/index.ts";
import { Button } from "./button.tsx";
import { Count } from "./count.tsx";

/**
 * Clears every filter of a list: the shared neutral outline button (36 px, radius 10) with the x icon and the
 * number of filters on as a filled badge. It shows only while a filter is on.
 */
export function ClearFiltersButton({
  count,
  onClear,
  className,
}: {
  count: number;
  onClear: () => void;
  className?: string;
}) {
  if (count <= 0) return null;
  return (
    <Button variant="neutral" icon="x" onClick={onClear} className={className}>
      {t("ui.clear.filters")}
      <Count n={count} filled />
    </Button>
  );
}
