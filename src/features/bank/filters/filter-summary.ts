import "server-only";
import type { Locale, useTranslations } from "next-intl";
import { examOf } from "@/features/catalog/exams";
import { topicName } from "@/features/catalog/topics";
import type { BankQuery } from "../search";

export function activeFilters(
  examId: string,
  { topic, number, source, level, status }: BankQuery,
  t: ReturnType<typeof useTranslations<"Bank">>,
  locale: Locale,
) {
  return [
    topic && topicName(topic, locale),
    number && t("position", { number }),
    source &&
      t("labelSource", { source, faculty: examOf(examId).facultyShort }),
    level && t("taskLevel", { level }),
    status && t("labelStatus", { status }),
  ].filter(Boolean);
}

export function filterLabel(
  examId: string,
  filters: BankQuery,
  t: ReturnType<typeof useTranslations<"Bank">>,
  locale: Locale,
) {
  const query = filters.q && t("labelQuery", { query: filters.q });
  return (
    [...activeFilters(examId, filters, t, locale), query]
      .filter(Boolean)
      .join(" · ") || t("all")
  );
}
