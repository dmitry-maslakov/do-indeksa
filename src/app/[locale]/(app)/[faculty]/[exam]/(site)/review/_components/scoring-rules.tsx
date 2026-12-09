import { useFormatter, useTranslations } from "next-intl";
import type { Penalty } from "@/features/catalog/penalty";

export function ScoringRules({ penalty }: { penalty: Penalty }) {
  const t = useTranslations("Review");
  const format = useFormatter();
  const { wrong, blank } = penalty;

  return "share" in wrong
    ? t("rules", {
        by: "share",
        share: format.number(wrong.share, { style: "percent" }),
        points: 0,
        blank,
      })
    : t("rules", { by: "points", share: "", points: wrong.points, blank });
}
