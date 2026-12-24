import { describe, expect, it } from "vitest";
import { dayMs, hourMs } from "@/lib/dates";
import {
  alphaAt,
  candidate,
  history,
  learningAt,
  start as now,
} from "./learning.fixture";
import { pickTask } from "./pick-task";
import type { TaskHistory } from "./state";
import type { Candidate } from "./types";

type Tasks = Record<string, TaskHistory>;

const pick = (
  candidates: Candidate[],
  {
    alpha = alphaAt(1),
    tasks = {} as Tasks,
    picked = [] as Candidate[],
    pool = [...candidates, ...picked] as Candidate[],
  } = {},
) =>
  pickTask({
    learning: learningAt(alpha, pool, tasks),
    candidates,
    picked,
    now,
  })?.taskId;

const fresh = (n: number) =>
  Array.from({ length: n }, (_, i) => candidate(`new${i}`, 1));

describe("pickTask", () => {
  const easy = candidate("easy", 1);
  const medium = candidate("medium", 2);
  const hard = candidate("hard", 3);

  it("prefers the task a student is likely to solve, but not surely", () => {
    expect(pick([easy, hard], { alpha: -1.5 })).toBe("easy");
    expect(pick([easy, hard], { alpha: 1.5 })).toBe("hard");
    expect(pick([medium, hard], { alpha: -1 })).toBe("medium");
  });

  it("prefers a due repeat to a new task", () => {
    const tasks = { easy: history({ difficulty: 1 }) };
    const twin = candidate("twin", 1);
    expect(pick([twin, easy])).toBe("twin");
    expect(pick([twin, easy], { tasks })).toBe("easy");
  });

  it("keeps the candidate order on a tie", () => {
    const outside = [candidate("a", 1), candidate("b", 1)];
    expect(pick(outside, { pool: [] })).toBe("a");
  });

  it("picks nothing without an allowed candidate", () => {
    expect(pick([])).toBeUndefined();
  });

  it("allows two repeats in every six tasks", () => {
    const r = (id: string) => candidate(id, 1);
    const due = { r1: history(), r2: history(), r3: history() };
    const third = (picked: Candidate[], tasks: Tasks = due) =>
      pick([r("r3")], { tasks, picked });
    expect(third([r("r1")])).toBe("r3");
    expect(third([r("r1"), ...fresh(3), r("r2")])).toBeUndefined();
    expect(third([r("r1"), ...fresh(4), r("r2")])).toBe("r3");
    expect(pick([r("new")], { tasks: due, picked: [r("r1"), r("r2")] })).toBe(
      "new",
    );
    const later = { dueAt: now + dayMs };
    const once = { ...due, again: history(later) };
    const twice = { ...due, again: history({ ...later, tries: 2 }) };
    expect(third([r("again"), r("r1")], once)).toBe("r3");
    expect(third([r("again"), r("r1")], twice)).toBeUndefined();
  });

  describe("for a repeat two levels above the topic", () => {
    const due = history({ difficulty: 3 });
    const near = candidate("near", 1);

    it("takes it when nothing nearer is due in the topic", () => {
      const later = candidate("later", 2);
      const elsewhere = { ...near, taskId: "elsewhere", topic: "limits" };
      const tasks = {
        hard: due,
        later: history({ difficulty: 2, dueAt: now + dayMs }),
        elsewhere: history({
          topic: "limits",
          difficulty: 1,
          lastResult: "clean",
        }),
      };
      expect(pick([hard, later, elsewhere], { tasks })).toBe("hard");
    });

    it("takes a nearer due task first", () => {
      const tasks = {
        near: history({ difficulty: 1, lastResult: "clean" }),
        hard: due,
      };
      expect(pick([hard, near], { tasks })).toBe("near");
      expect(pick([hard], { tasks, picked: [near] })).toBe("hard");
      expect(pick([hard], { tasks })).toBe("hard");
    });

    it("takes at most one a day in a topic", () => {
      const again = { difficulty: 4, tries: 2, dueAt: now + dayMs } as const;
      const after = (over: Partial<TaskHistory>, picked = fresh(4)) =>
        pick([hard], {
          tasks: { hard: due, done: history({ ...again, ...over }) },
          picked,
        });
      expect(after({}, [candidate("done", 4)])).toBeUndefined();
      expect(after({}, [candidate("new", 4)])).toBe("hard");
      const today = { lastTryAt: now - 9.5 * hourMs };
      expect(after(today)).toBeUndefined();
      expect(after({ ...today, tz: "America/New_York" })).toBe("hard");
      expect(after({ ...today, tries: 1 })).toBe("hard");
      expect(after({ lastTryAt: now - dayMs })).toBe("hard");
    });
  });
});
