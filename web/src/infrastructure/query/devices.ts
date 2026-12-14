import type { StudioApi } from "../../application/ports.ts";
import { queryKeys } from "./keys.ts";

export function devicesQueryOptions(api: StudioApi) {
  return {
    queryKey: queryKeys.devices,
    queryFn: () => api.devices(),
  } as const;
}
