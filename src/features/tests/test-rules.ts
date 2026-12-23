import "server-only";
import type { TestRules } from "@/db/columns";
import { slotRules } from "@/features/variants/variants";
import { weeklyVariant } from "@/features/variants/weekly";

interface FinishedTest {
  examId: string;
  variantId: string;
  taskIds: string[];
  finishedAt: Date;
}

export const currentRules = ({
  examId,
  variantId,
  taskIds,
  finishedAt,
}: FinishedTest): TestRules => ({
  ...slotRules(examId, taskIds),
  weekly: weeklyVariant(examId, finishedAt)?.id === variantId,
});

export const rulesOf = (test: FinishedTest & { rules: TestRules | null }) =>
  test.rules ?? currentRules(test);
