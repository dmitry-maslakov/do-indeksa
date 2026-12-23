import "server-only";
import type { Variant } from "content-collections";
import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { examWords } from "@/features/catalog/exam-words";
import { type ExamVariant, minutesOf } from "./variants";

export async function variantTitle(variant: ExamVariant, locale: Locale) {
  const t = await getTranslations({ locale, namespace: "Variants" });
  if (variant.kind === "custom") return t("custom");
  if (variant.kind === "official" && variant.year) {
    const solve = await getTranslations({ locale, namespace: "Solve" });
    return solve("exam", { faculty: "own", year: String(variant.year) });
  }
  return variant.title ?? variant.id;
}

export async function variantMetadata(
  examId: string,
  variant: ExamVariant,
): Promise<Metadata> {
  const locale = await getLocale();
  const format = {
    tasks: variant.taskIds.length,
    minutes: minutesOf(examId, variant),
  };
  if (variant.kind === "official" && variant.year) {
    const t = await getTranslations("Metadata");
    const facts = {
      ...format,
      ...(await examWords(examId, locale)),
      year: String(variant.year),
    };
    return {
      title: t("examTestTitle", facts),
      description: t("examTestDescription", facts),
    };
  }
  const t = await getTranslations("Variants");
  return {
    title: await variantTitle(variant, locale),
    description: t("format", format),
  };
}

const solutionsFacts = async (
  examId: string,
  variant: Variant,
  locale: Locale,
) => ({
  ...(await examWords(examId, locale)),
  kind: variant.kind,
  year: String(variant.year ?? ""),
  title: variant.title,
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
