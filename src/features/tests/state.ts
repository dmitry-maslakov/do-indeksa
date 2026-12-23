import { isEqual } from "es-toolkit";
import type { TestDraft, Visit } from "@/db/test-draft";
import { dayMs, minuteMs } from "@/lib/dates";

interface TestProgress {
  current: number;
  answers: string[][];
}

export interface TestTiming {
  startedAt: number;
  minutes: number;
  visits: Visit[];
}

interface TestActivity {
  updatedAt: number;
  visits: Visit[];
}

const leftAfterMs = dayMs;

export const isAnswered = (parts: string[]) => parts.some(Boolean);

export const answeredCount = (test: Pick<TestProgress, "answers">) =>
  test.answers.filter(isAnswered).length;

export const hasNewAnswers = (
  answers: string[][],
  finished: (string[] | null | undefined)[],
) =>
  answers.some((parts, i) => isAnswered(parts) && !isEqual(parts, finished[i]));

export function arrange(
  { answers, visits }: TestDraft,
  from: string[],
  to: string[],
): TestDraft {
  if (isEqual(from, to)) return { answers, visits };
  return {
    answers: to.map((id) => answers[from.indexOf(id)] ?? []),
    visits: visits.flatMap((visit) => {
      const task = to.indexOf(from[visit.task] ?? "");
      return task < 0 ? [] : [{ ...visit, task }];
    }),
  };
}

export function nextIndex(test: TestProgress) {
  return [test.current, ...test.answers.keys()].find(
    (i) => !isAnswered(test.answers[i] ?? []),
  );
}

const awayMs = (visits: Visit[]) =>
  visits.reduce((away, visit, i) => {
    const gap = visit.startedAt - (visits[i - 1]?.endedAt ?? visit.startedAt);
    return gap > leftAfterMs ? away + gap : away;
  }, 0);

export const elapsedMs = (
  test: Pick<TestTiming, "startedAt" | "visits">,
  now: number,
) => now - test.startedAt - awayMs(test.visits);

export const overtimeMs = (test: TestTiming, now: number) =>
  elapsedMs(test, now) - test.minutes * minuteMs;

export const overtimeAt = (test: TestTiming, now: number) =>
  overtimeMs(test, now) > 0;

export const lastActiveAt = (test: TestActivity) =>
  Math.max(test.updatedAt, test.visits.at(-1)?.endedAt ?? 0);

export const isLeft = (test: TestActivity, now: number) =>
  now - lastActiveAt(test) > leftAfterMs;
