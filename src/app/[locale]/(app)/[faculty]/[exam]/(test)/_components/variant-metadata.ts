import "server-only";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { examWords } from "@/features/catalog/exam-words";
import { paperFacts } from "@/features/catalog/source";
import { paperName, variantTitle } from "@/features/variants/variant-title";
import { type ExamVariant, minutesOf } from "@/features/variants/variants";

export async function variantMetadata(
  examId: string,
  variant: ExamVariant,
): Promise<Metadata> {
  const locale = await getLocale();
  const format = {
    tasks: variant.taskIds.length,
    minutes: minutesOf(examId, variant),
  };
  if (variant.kind === "official") {
    const t = await getTranslations("Metadata");
    const facts = {
      ...format,
      ...(await examWords(examId, locale)),
      ...paperFacts(variant),
    };
    return {
      title: t("examTestTitle", {
        ...facts,
        year: await paperName(variant, locale),
      }),
      description: t("examTestDescription", facts),
    };
  }
  const t = await getTranslations("Variants");
  return {
    title: await variantTitle(variant, locale),
    description: t("format", format),
  };
}
