import { dayMs } from "@/lib/dates";
import type { Try, TryResult } from "../types";

const repeatAfterMs: Record<TryResult, number> = {
  wrong: dayMs,
  partlyRight: 3 * dayMs,
  helped: 7 * dayMs,
  clean: 30 * dayMs,
};

const missedRepeatAfterMs = 3 * dayMs;

const missedAgainAfterMs = 6 * dayMs;

export const isSolved = (result: TryResult) =>
  result === "clean" || result === "helped";

export function intervalAfter([first, ...repeats]: Try[]) {
  if (!first) return 0;
  if (repeats.length === 0) return repeatAfterMs[first.result];
  const misses =
    repeats.length - 1 - repeats.findLastIndex((t) => isSolved(t.result));
  if (misses === 0) return repeatAfterMs.clean;
  return misses === 1 ? missedRepeatAfterMs : missedAgainAfterMs;
}
