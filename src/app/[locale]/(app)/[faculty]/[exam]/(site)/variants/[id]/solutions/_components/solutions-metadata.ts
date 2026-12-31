import "server-only";
import type { Variant } from "content-collections";
import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { examWords } from "@/features/catalog/exam-words";
import { paperFacts } from "@/features/catalog/source";
import { paperName } from "@/features/variants/variant-title";

const solutionsFacts = async (
  examId: string,
  variant: Variant,
  locale: Locale,
) => ({
  ...(await examWords(examId, locale)),
  kind: variant.kind,
  ...(variant.kind === "official"
    ? { ...paperFacts(variant), title: await paperName(variant, locale) }
    : { year: "", sitting: 0, mock: 0, title: variant.title }),
  tasks: variant.taskIds.length,
});

export async function solutionsTitle(
  examId: string,
  variant: Variant,
  locale: Locale,
) {
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return t("solutionsTitle", await solutionsFacts(examId, variant, locale));
}

export async function solutionsMetadata(
  examId: string,
  variant: Variant,
): Promise<Metadata> {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "Metadata" });
  const facts = await solutionsFacts(examId, variant, locale);
  return {
    title: t("solutionsTitle", facts),
    description: t("solutionsDescription", facts),
  };
}
