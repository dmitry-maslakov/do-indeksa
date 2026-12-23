import { unstable_isUnrecognizedActionError } from "next/navigation";
import { useTranslations } from "next-intl";
import type { ServerError } from "@/server/action-client";

export interface ActionError {
  serverError?: ServerError;
  thrownError?: unknown;
}

export const isOutdated = (error?: ActionError) =>
  error?.serverError === "outdated" ||
  unstable_isUnrecognizedActionError(error?.thrownError);

export function useErrorText() {
  const t = useTranslations("Errors");
  return (error?: ActionError) => {
    if (isOutdated(error)) return t("updated");
    return typeof navigator !== "undefined" && !navigator.onLine
      ? t("offline")
      : t("unexpected");
  };
}
