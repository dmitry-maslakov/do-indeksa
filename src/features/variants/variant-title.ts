import "server-only";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { type PaperRound, paperFacts } from "@/features/catalog/source";
import type { ExamVariant } from "./variants";

export async function paperName(paper: PaperRound, locale: Locale) {
  const t = await getTranslations({ locale, namespace: "Solve" });
  return t("paper", paperFacts(paper));
}

export async function variantTitle(variant: ExamVariant, locale: Locale) {
  const t = await getTranslations({ locale, namespace: "Variants" });
  if (variant.kind === "custom") return t("custom");
  if (variant.kind === "official") {
    const solve = await getTranslations({ locale, namespace: "Solve" });
    return solve("exam", {
      faculty: "own",
      year: await paperName(variant, locale),
    });
  }
  return variant.title;
}
