import { round, sumBy } from "es-toolkit";
import { isRight, type PartOutcome } from "@/db/columns";
import type { OptionLetter } from "@/features/catalog/choice";
import type { YesNo } from "@/features/catalog/kinds";
import { type Costs, costDigits } from "@/features/catalog/penalty";
import type { Slot } from "@/features/variants/variants";
import { minuteMs } from "@/lib/dates";
import { type Segment, segmentOf } from "@/lib/strip";

export interface ReviewAttempt {
  taskId: string;
  outcomes: PartOutcome[];
  correct: boolean;
  durationMs?: number;
}

export type Shown =
  | { html: string }
  | { yesno: YesNo }
  | { letters: OptionLetter[] };

export interface PartAnswer {
  key: Shown;
  given?: Shown;
}

export type TaskAnswers = Record<string, PartAnswer[]>;

export type ReviewRow<
  T extends Slot = Slot,
  A extends ReviewAttempt = ReviewAttempt,
> = T & {
  attempt?: A;
  earned: number;
  segment: Segment;
};

export interface Tally {
  segment: Segment;
  count: number;
  points: number;
}

export interface Review<
  T extends Slot = Slot,
  A extends ReviewAttempt = ReviewAttempt,
> {
  rows: ReviewRow<T, A>[];
  tally: Tally[];
  score: number;
  max: number;
  correct: number;
  timed: boolean;
  spentMs: number;
}

const timedFromMs = minuteMs;

const isBlank = (outcomes: PartOutcome[]) =>
  outcomes.every((outcome) => outcome === "empty");

export const reviewHref = (testId: string) => `/review/${testId.slice(0, 8)}`;

const creditDigits = 1;

const pointsIn = (rows: ReviewRow[]) =>
  round(
    sumBy(rows, (row) => row.earned),
    rows.some((row) => row.costs) ? costDigits : creditDigits,
  );

export function creditOf(
  outcomes: PartOutcome[],
  points: number,
  scoring: Slot["scoring"],
) {
  const right = outcomes.filter(isRight).length;
  if (right === 0 || (scoring === "whole" && right < outcomes.length)) return 0;
  return Math.round((points * right * 10) / outcomes.length) / 10;
}

type Scored = Pick<ReviewRow, "segment" | "earned">;

function penalized(
  attempt: ReviewAttempt | undefined,
  points: number,
  costs: Costs,
): Scored {
  if (!attempt || isBlank(attempt.outcomes))
    return { segment: "none", earned: -costs.blank };
  if (attempt.correct) return { segment: "done", earned: points };
  return attempt.outcomes.includes("dontKnow")
    ? { segment: "dontKnow", earned: 0 }
    : { segment: "error", earned: -costs.wrong };
}

function scored(
  attempt: ReviewAttempt | undefined,
  { points, scoring, costs }: Slot,
): Scored {
  if (costs) return penalized(attempt, points, costs);
  const outcomes = attempt?.outcomes ?? [];
  return {
    segment: isBlank(outcomes) ? "none" : segmentOf(outcomes.map(isRight)),
    earned: creditOf(outcomes, points, scoring),
  };
}

const tallied: Segment[] = ["done", "error", "dontKnow", "none"];

const tallyOf = (rows: ReviewRow[]): Tally[] =>
  tallied.flatMap((segment) => {
    const mine = rows.filter((row) => row.costs && row.segment === segment);
    return mine.length > 0
      ? { segment, count: mine.length, points: pointsIn(mine) }
      : [];
  });

export function review<T extends Slot, A extends ReviewAttempt>(
  tasks: T[],
  attempts: A[],
): Review<T, A> {
  const byTask = new Map(attempts.map((a) => [a.taskId, a]));
  const rows = tasks.map((task) => {
    const attempt = byTask.get(task.taskId);
    return { ...task, attempt, ...scored(attempt, task) };
  });

  return {
    rows,
    tally: tallyOf(rows),
    score: pointsIn(rows),
    max: sumBy(rows, (r) => r.points),
    correct: rows.filter((r) => r.attempt?.correct).length,
    timed: rows.some((r) => (r.attempt?.durationMs ?? 0) >= timedFromMs),
    spentMs: sumBy(rows, (r) => r.attempt?.durationMs ?? 0),
  };
}
