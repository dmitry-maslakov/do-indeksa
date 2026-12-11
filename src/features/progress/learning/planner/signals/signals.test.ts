import { describe, expect, it } from "vitest";
import { dayMs } from "@/lib/dates";
import { defaultPolicy } from "../../policy";
import type { TaskHistory } from "../../state";
import { candidate, history, learningAt, start } from "../learning.fixture";
import { examGain } from "./exam-gain";
import { repeatDue } from "./repeat-due";

const easy = candidate("easy", 1);

const hard = candidate("hard", 3, "graph");

const pool = [easy, hard];

const context = (alpha: number, tasks: Record<string, TaskHistory> = {}) => ({
  learning: learningAt(alpha, pool, tasks),
  candidates: [],
  picked: [],
  policy: defaultPolicy,
  now: start,
});

describe("examGain", () => {
  it("prefers the task a student is likely to solve, but not surely", () => {
    const weak = context(-1.5);
    expect(examGain.score(easy, weak)).toBeGreaterThan(
      examGain.score(hard, weak),
    );
    const strong = context(1.5);
    expect(examGain.score(hard, strong)).toBeGreaterThan(
      examGain.score(easy, strong),
    );
  });

  it("gives a due repeat a bonus", () => {
    expect(
      examGain.score(easy, context(0, { easy: history({ difficulty: 1 }) })),
    ).toBeCloseTo(1.15 * examGain.score(easy, context(0)));
  });

  it("scores nothing for a task outside the exam", () => {
    expect(examGain.score(candidate("other", 2), context(0))).toBe(0);
  });
});

describe("repeatDue", () => {
  const scoreOf = (over: Partial<TaskHistory>, taskId = "t") =>
    repeatDue.score(candidate(taskId, 2), context(0, { t: history(over) }));

  it("scores a due task by the result of its last try", () => {
    expect(
      (["wrong", "partlyRight", "helped", "clean"] as const).map((lastResult) =>
        scoreOf({ lastResult }),
      ),
    ).toEqual([1, 0.75, 0.5, 0.25]);
  });

  it("scores nothing before the task is due or without a history", () => {
    expect(scoreOf({ dueAt: start + 1 })).toBe(0);
    expect(scoreOf({}, "other")).toBe(0);
  });

  it("breaks a tie toward the longest overdue, below the next priority", () => {
    const week = scoreOf({ dueAt: start - 7 * dayMs });
    expect(week).toBeCloseTo(1.1);
    expect(scoreOf({ dueAt: start - dayMs })).toBeLessThan(week);
    expect(
      scoreOf({ lastResult: "partlyRight", dueAt: start - 365 * dayMs }),
    ).toBeLessThan(scoreOf({}));
  });
});
