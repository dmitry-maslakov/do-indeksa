import type { PartOutcome } from "@/db/columns";
import type { PartAnswer } from "@/features/tests/comparisons";
import type { ReviewRow } from "@/features/tests/review";
import type { VariantTask } from "@/features/variants/variants";

export interface ReviewEntry
  extends Omit<ReviewRow<VariantTask>, "attempt" | "costs"> {
  href?: string;
  penalized: boolean;
  ms: number;
  minutesSpent: number;
  answers: PartAnswer[];
  outcomes: PartOutcome[];
}
