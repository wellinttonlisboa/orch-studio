import type { UpdateCheck } from "./project.ts";

/** What the update panel says: the result of the last check, or that one is running. */
export type UpdateView = "checking" | "upToDate" | "available" | "changes" | "error";

/** The new version, when the check found one with a different number; null for new changes under the same number. */
export function updateTarget(check: UpdateCheck | null): string | null {
  return check?.latest && check.latest !== check.current ? check.latest : null;
}

export function updateView(check: UpdateCheck | null, checking: boolean): UpdateView {
  if (checking) return "checking";
  if (!check || check.error) return "error";
  if (!check.available) return "upToDate";
  return updateTarget(check) ? "available" : "changes";
}

/** A long folder path kept readable in a narrow row: the first two folders and the last one, the middle elided. */
export function shortPath(path: string): string {
  const parts = path.split("/").filter(Boolean);
  if (parts.length <= 3) return path;
  return "/" + parts[0] + "/" + parts[1] + "/…/" + parts[parts.length - 1];
}
