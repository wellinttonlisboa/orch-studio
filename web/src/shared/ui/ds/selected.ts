import { cn } from "../../lib/cn.ts";

/**
 * The one selected/active look of tabs, segments, choices and selected rows: the violet gradient of the
 * rail's active item (#8b7bff to #5b6cff) with white text. Below 1024px the violet tokens already switch
 * to the mobile AA pair (#6c57ff to #4e61ff), so the same classes follow the screen size.
 */
export const selectedClassName =
  "bg-gradient-to-br from-violet to-violet-2 font-semibold text-white hover:from-violet hover:to-violet-2 hover:text-white";

/** Selected look that also recolours nested labels (paths, hints) to white. */
export const selectedWithChildrenClassName = cn(selectedClassName, "[&_*]:text-white");

/** Selected look for Radix toggle-group items, driven by data-state=on. */
export const selectedStateOnClassName =
  "data-[state=on]:bg-gradient-to-br data-[state=on]:from-violet data-[state=on]:to-violet-2 data-[state=on]:font-semibold data-[state=on]:text-white data-[state=on]:shadow-none data-[state=on]:hover:text-white";

/** Selected look for Radix tabs triggers, driven by data-state=active. */
export const selectedStateActiveClassName =
  "data-[state=active]:bg-gradient-to-br data-[state=active]:from-violet data-[state=active]:to-violet-2 data-[state=active]:font-semibold data-[state=active]:text-white data-[state=active]:hover:text-white";
