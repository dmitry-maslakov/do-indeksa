import { useTranslations } from "next-intl";
import {
  amountOf,
  type Penalty,
  penaltyFacts,
} from "@/features/catalog/penalty";

export function ScoringRules({ penalty }: { penalty: Penalty }) {
  const t = useTranslations("Review");
  const points = useTranslations("Points");

  return t(
    "rules",
    penaltyFacts(penalty, (x) => points("amount", amountOf(x, "admission"))),
  );
}
