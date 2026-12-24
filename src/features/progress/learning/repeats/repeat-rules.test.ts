import { expect, it } from "vitest";
import { dayMs } from "@/lib/dates";
import { history, start as now } from "../learning.fixture";
import type { TaskHistory } from "../state";
import { repeatScore } from "./repeat-rules";

const scoreOf = (over: Partial<TaskHistory>) => repeatScore(history(over), now);

it("scores a due task by the result of its last try", () => {
  expect(
    (["wrong", "partlyRight", "helped", "clean"] as const).map((lastResult) =>
      scoreOf({ lastResult }),
    ),
  ).toEqual([1, 0.75, 0.5, 0.25]);
});

it("scores nothing before the task is due or without a history", () => {
  expect(scoreOf({ dueAt: now + 1 })).toBe(0);
  expect(repeatScore(undefined, now)).toBe(0);
});

it("breaks a tie toward the longest overdue, below the next priority", () => {
  const week = scoreOf({ dueAt: now - 7 * dayMs });
  expect(week).toBeCloseTo(1.1);
  expect(scoreOf({ dueAt: now - dayMs })).toBeLessThan(week);
  expect(
    scoreOf({ lastResult: "partlyRight", dueAt: now - 365 * dayMs }),
  ).toBeLessThan(scoreOf({}));
});
