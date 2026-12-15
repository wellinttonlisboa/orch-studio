import { cn } from "../../lib/cn.ts";

/**
 * The one selected/active look of tabs, segments, choices and selected rows: the AA-safe violet gradient
 * #6c57ff to #4e61ff with white text (at least 4.5:1), on desktop and mobile, the rail included. Primary buttons keep the #8b7bff to #5b6cff tokens.
 */
export const selectedClassName =
  "bg-gradient-to-br from-selected-from to-selected-to font-semibold text-white hover:from-selected-from hover:to-selected-to hover:text-white";

/** Selected look that also recolours nested labels (paths, hints) to white. */
export const selectedWithChildrenClassName = cn(selectedClassName, "[&_*]:text-white");

/** Selected look for Radix toggle-group items, driven by data-state=on. */
export const selectedStateOnClassName =
  "data-[state=on]:bg-gradient-to-br data-[state=on]:from-selected-from data-[state=on]:to-selected-to data-[state=on]:font-semibold data-[state=on]:text-white data-[state=on]:shadow-none data-[state=on]:hover:text-white";

/** Selected look for Radix tabs triggers, driven by data-state=active. */
export const selectedStateActiveClassName =
  "data-[state=active]:bg-gradient-to-br data-[state=active]:from-selected-from data-[state=active]:to-selected-to data-[state=active]:font-semibold data-[state=active]:text-white data-[state=active]:hover:text-white";
