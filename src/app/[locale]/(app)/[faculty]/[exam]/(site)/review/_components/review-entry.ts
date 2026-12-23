import type { PartOutcome } from "@/db/columns";
import type { RenderedChoice } from "@/features/catalog/choice";
import type { PartLabel } from "@/features/catalog/parts";
import type { PointsUnit } from "@/features/catalog/penalty";
import type { PartAnswer } from "@/features/tests/comparisons";
import type { Slot } from "@/features/variants/variants";
import type { Segment } from "@/lib/strip";

export interface ReviewEntry {
  taskId: string;
  href?: string;
  number: number;
  topicName: string;
  statement: string;
  parts: PartLabel[];
  choice: RenderedChoice | null;
  scoring: Slot["scoring"];
  unit: PointsUnit;
  points: number;
  earned: number;
  segment: Segment;
  penalized: boolean;
  ms: number;
  minutesSpent: number;
  answers: PartAnswer[];
  outcomes: PartOutcome[];
}
