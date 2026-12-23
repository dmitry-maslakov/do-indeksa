import { describe, expect, it } from "vitest";
import { dayMs, hourMs, minuteMs } from "@/lib/dates";
import {
  answeredCount,
  arrange,
  elapsedMs,
  hasNewAnswers,
  isLeft,
  lastActiveAt,
  nextIndex,
  overtimeAt,
} from "./state";

const visit = (task: number, startedAt: number, endedAt: number) => ({
  task,
  startedAt,
  endedAt,
});

const run = { current: 1, answers: [["2", ""], [""], ["", ""], ["x"]] };

describe("run progress", () => {
  it("counts tasks with any answered part", () => {
    expect(answeredCount(run)).toBe(2);
  });
});

describe("answers given after a test was finished", () => {
  const finished = [["2", ""], undefined, ["x"]];

  it("are new when the finished test lacks them", () => {
    expect(hasNewAnswers([["2", ""], ["5"], ["x"]], finished)).toBe(true);
    expect(hasNewAnswers([["2", "3"], [""], ["x"]], finished)).toBe(true);
    expect(hasNewAnswers([["2", ""], [""], ["y"]], finished)).toBe(true);
  });

  it("are not new when they are the same or fewer", () => {
    expect(hasNewAnswers([["2", ""], [""], ["x"]], finished)).toBe(false);
    expect(hasNewAnswers([["", ""], [""], ["x"]], finished)).toBe(false);
    expect(hasNewAnswers([], finished)).toBe(false);
  });
});

describe("a draft arranged by task", () => {
  const draft = { answers: [["1"], ["2"]], visits: [visit(0, 0, 1)] };

  it("moves answers and visits with their tasks", () => {
    expect(arrange(draft, ["a", "b"], ["b", "a"])).toEqual({
      answers: [["2"], ["1"]],
      visits: [visit(1, 0, 1)],
    });
  });

  it("drops an absent task and leaves a new one empty", () => {
    expect(arrange(draft, ["a", "b"], ["b", "c"])).toEqual({
      answers: [["2"], []],
      visits: [],
    });
  });

  it("stays as it is when the order is the same", () => {
    expect(arrange(draft, ["a", "b"], ["a", "b"])).toEqual(draft);
  });
});

describe("continue hints", () => {
  it("prefers the current task, then the first unanswered one", () => {
    expect(nextIndex(run)).toBe(1);
    expect(nextIndex({ ...run, current: 0 })).toBe(1);
    expect(nextIndex({ current: 0, answers: [["1"]] })).toBeUndefined();
  });

  it("tells a run finished after the limit from one in time", () => {
    const at = { startedAt: 0, minutes: 240, visits: [visit(0, 0, 0)] };
    expect(overtimeAt(at, 240 * minuteMs)).toBe(false);
    expect(overtimeAt(at, 240 * minuteMs + 1)).toBe(true);
  });
});

describe("time away from a test", () => {
  it("counts a break of up to a day", () => {
    const visits = [
      visit(0, 0, hourMs),
      visit(1, dayMs + hourMs, dayMs + hourMs),
    ];
    expect(elapsedMs({ startedAt: 0, visits }, dayMs + 2 * hourMs)).toBe(
      dayMs + 2 * hourMs,
    );
  });

  it("leaves out each break longer than a day", () => {
    const visits = [
      visit(0, 0, hourMs),
      visit(1, 30 * dayMs, 30 * dayMs + hourMs),
      visit(2, 40 * dayMs, 40 * dayMs),
    ];
    const now = 40 * dayMs + hourMs;
    expect(elapsedMs({ startedAt: 0, visits }, now)).toBe(3 * hourMs);
    expect(overtimeAt({ startedAt: 0, minutes: 240, visits }, now)).toBe(false);
  });

  it("calls a test left a day after anything happened in it", () => {
    const test = { updatedAt: hourMs, visits: [visit(0, 0, 2 * hourMs)] };
    expect(lastActiveAt(test)).toBe(2 * hourMs);
    expect(isLeft(test, dayMs + 2 * hourMs)).toBe(false);
    expect(isLeft(test, dayMs + 2 * hourMs + 1)).toBe(true);
    expect(isLeft({ ...test, updatedAt: dayMs }, 2 * dayMs)).toBe(false);
  });
});
