import type { StudioApi } from "../../application/ports.ts";
import { queryKeys } from "./keys.ts";

export function pushPreferencesQueryOptions(api: StudioApi) {
  return {
    queryKey: queryKeys.pushPreferences,
    queryFn: () => api.pushPreferences(),
  } as const;
}
