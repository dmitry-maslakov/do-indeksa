import "server-only";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import type { ExamVariant } from "./variants";

export async function variantTitle(variant: ExamVariant, locale: Locale) {
  const t = await getTranslations({ locale, namespace: "Variants" });
  if (variant.kind === "custom") return t("custom");
  if (variant.kind === "official") {
    const solve = await getTranslations({ locale, namespace: "Solve" });
    return solve("exam", { faculty: "own", year: String(variant.year) });
  }
  return variant.title;
}
