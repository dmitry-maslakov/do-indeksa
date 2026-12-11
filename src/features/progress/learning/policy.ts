import { dayMs, hourMs } from "@/lib/dates";
import type { TryResult } from "./types";

export const taskSignalNames = ["examGain", "repeatDue"] as const;

export type TaskSignalName = (typeof taskSignalNames)[number];

export interface LearningPolicy {
  attemptGapMs: number;
  repeatAfterMs: Record<TryResult, number>;
  solvedRepeatAfterMs: number;
  missedRepeatAfterMs: number;
  missedAgainAfterMs: number;
  repeatPriority: Record<TryResult, number>;
  overdueExtra: number;
  overdueHalfMs: number;
  maxRepeats: number;
  repeatsWindow: number;
  repeatLevelsAbove: number;
  stretchLevelsAbove: number;
  signalWeights: Record<TaskSignalName, number>;
}

export const defaultPolicy: LearningPolicy = {
  attemptGapMs: hourMs,
  repeatAfterMs: {
    wrong: dayMs,
    partlyRight: 3 * dayMs,
    helped: 7 * dayMs,
    clean: 30 * dayMs,
  },
  solvedRepeatAfterMs: 30 * dayMs,
  missedRepeatAfterMs: 3 * dayMs,
  missedAgainAfterMs: 6 * dayMs,
  repeatPriority: { wrong: 1, partlyRight: 0.75, helped: 0.5, clean: 0.25 },
  overdueExtra: 0.2,
  overdueHalfMs: 7 * dayMs,
  maxRepeats: 2,
  repeatsWindow: 6,
  repeatLevelsAbove: 1,
  stretchLevelsAbove: 3,
  signalWeights: { examGain: 1, repeatDue: 1 },
};
