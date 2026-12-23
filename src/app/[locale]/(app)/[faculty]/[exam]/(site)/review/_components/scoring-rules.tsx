import { useTranslations } from "next-intl";
import {
  amountOf,
  type Penalty,
  type PointsUnit,
  penaltyFacts,
} from "@/features/catalog/penalty";

export function ScoringRules({
  penalty,
  unit,
}: {
  penalty: Penalty;
  unit: PointsUnit;
}) {
  const t = useTranslations("Review");
  const points = useTranslations("Points");

  return t("rules", {
    ...penaltyFacts(penalty, (x) => points("amount", amountOf(x, unit))),
    unit,
  });
}
