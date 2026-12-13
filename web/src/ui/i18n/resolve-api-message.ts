import { ApiError } from "../../application/ports.ts";
import { t } from "./index.ts";

export type StructuredApiError = {
  code: string;
  params?: Record<string, string | number>;
};

export function isStructuredApiError(value: unknown): value is StructuredApiError {
  return (
    typeof value === "object" &&
    value !== null &&
    "code" in value &&
    typeof (value as StructuredApiError).code === "string"
  );
}

/** Turn a stable API code (+ params) into localized UI text. */
export function resolveStructuredError(error: StructuredApiError | null | undefined): string {
  if (!error?.code) return "";
  return t(error.code, error.params);
}

/** Localized message for thrown API failures (never shows raw server prose). */
export function resolveApiError(error: unknown): string {
  if (error instanceof ApiError && error.code)
    return resolveStructuredError({ code: error.code, params: error.params });
  if (error instanceof ApiError) return t("api.error.generic");
  return t("api.error.generic");
}
