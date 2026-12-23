import type { Task } from "content-collections";
import { range } from "es-toolkit";
import { describe, expect, it, vi } from "vitest";
import { searchBank } from "@/features/bank/search";
import { examOf } from "@/features/catalog/exams";
import { getTask, taskFacts } from "@/features/catalog/tasks";
import {
  composeTaskIds,
  swapIds,
} from "@/features/variants/custom/compose-set";
import { setId } from "@/features/variants/variant-id";
import { getVariant, inExamOrder, slotsOf } from "@/features/variants/variants";

const exam = "ftn-ranked";
const choiceExam = "ftn-chosen";

vi.mock("content-collections", async (importOriginal) => {
  const content = await importOriginal<typeof import("content-collections")>();
  const record = content.allExams.find((e) => e.id === "ftn-p1");
  const [template] = content.allTasks;
  const test = content.allTests.find((t) => t.id === "ftn-math");
  const tasks = (topic: string, name: string, copies: number[]) =>
    copies.flatMap((copy) =>
      [1, 2, 3, 4, 5].map((difficulty) => ({
        ...template,
        id: `${name}${difficulty}-${copy}`,
        topic,
        difficulty,
        source: "autorski",
        ...(copy === 2 && {
          choice: { many: false, options: ["1", "2"], correct: ["A"] },
          choiceRev: "rev",
        }),
      })),
    );
  const place = (difficulty: number[], points: number) => ({
    difficulty,
    points,
    minutes: points * 2,
  });
  const ranked = {
    ...record,
    id: "ftn-ranked",
    topics: ["trigonometry", "logarithms"],
    positions: [
      place([1], 3),
      place([2], 4),
      place([2, 3], 5),
      place([4], 6),
    ].map((p, i) => ({ number: i + 1, ...p })),
  };
  return {
    ...content,
    allVariants: [],
    allTasks: [
      ...tasks("logarithms", "log", [1, 2]),
      ...tasks("trigonometry", "trig", [1]),
      ...tasks("combinatorics", "komb", [1]),
      ...tasks("trigonometry", "foreign", [1]).map((task) => ({
        ...task,
        exams: ["ftn-chosen"],
      })),
    ],
    allTests: [
      ...content.allTests,
      { ...test, id: "picks", answers: "choice" },
    ],
    allExams: [
      ranked,
      { ...ranked, id: "ftn-chosen", test: "picks", order: 9 },
    ],
  };
});

const of = (id: string): Pick<Task, "topic" | "difficulty"> =>
  getTask(id) ?? { topic: "", difficulty: 0 };

const full = { mode: "exam" as const, topics: [] };

describe("a test whose places have no topics", () => {
  const { ids } = composeTaskIds(exam, full);

  it("is filled from the exam's topics, from easy to hard", () => {
    const levels = ids.map((id) => of(id).difficulty);
    expect(levels).toEqual(levels.toSorted());
    expect(levels).toHaveLength(4);
    expect(ids.filter((id) => of(id).topic === "logarithms")).toHaveLength(2);
    expect(ids.filter((id) => of(id).topic === "trigonometry")).toHaveLength(2);
  });

  it("leaves out a task for another exam", () => {
    const drawn = range(50).flatMap(() => composeTaskIds(exam, full).ids);
    const swapped = swapIds(exam, ["trig1-1", "trig2-1"]).flat();
    expect(drawn).toContain("trig1-1");
    expect([...drawn, ...swapped].filter((id) => id?.startsWith("f"))).toEqual(
      [],
    );
  });

  it("takes points and minutes from its places", () => {
    expect(
      slotsOf(exam, ids).map((s) => [s.number, s.points, s.minutes]),
    ).toEqual([
      [1, 3, 6],
      [2, 4, 8],
      [3, 5, 10],
      [4, 6, 12],
    ]);
  });

  it("takes the points of a short test from the difficulty of its tasks", () => {
    expect(
      slotsOf(exam, ["log2-1", "trig4-1"]).map((s) => [s.number, s.points]),
    ).toEqual([
      [1, 4],
      [2, 6],
    ]);
    expect(slotsOf(exam, ["log5-1"]).map((s) => s.points)).toEqual([6]);
  });

  it("falls back to the exam for topics it does not have", () => {
    const composed = composeTaskIds(exam, {
      mode: "topics",
      topics: ["combinatorics"],
    });
    expect(composed.fallback).toBe(true);
    expect(composed.ids).toHaveLength(4);
    expect(composed.ids.map((id) => of(id).topic)).not.toContain(
      "combinatorics",
    );
  });

  it("has as many tasks as the exam has places at most", () => {
    const more = ["log1-1", "log2-1", "log3-1", "log4-1", "log5-1"];
    expect(getVariant(exam, setId(more))).toBeUndefined();
    expect(getVariant(exam, setId(more.slice(1)))?.taskIds).toHaveLength(4);
  });

  it("keeps the order of tasks of one difficulty", () => {
    expect(
      inExamOrder(exam, ["trig2-1", "log3-1", "log2-1", "log1-1"]),
    ).toEqual(["log1-1", "trig2-1", "log2-1", "log3-1"]);
  });
});

describe("a swap", () => {
  it("keeps the difficulty, and the topic when it has another task", () => {
    expect(swapIds(exam, ["log2-1", "trig3-1"])).toEqual([
      ["log2-2", "trig3-1"],
      ["log2-1", "log3-1"],
    ]);
  });

  it("has nothing left when the test has every task of the difficulty", () => {
    expect(swapIds(exam, ["log2-1", "log2-2", "trig2-1"])).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });
});

describe("a choice test whose places have no topics", () => {
  it("takes only tasks with options", () => {
    const chosen = { mode: "topics" as const, topics: ["trigonometry"] };
    const whole = composeTaskIds(choiceExam, full);
    const fallen = composeTaskIds(choiceExam, chosen);
    expect([whole.fallback, fallen.fallback]).toEqual([false, true]);
    for (const { ids } of [whole, fallen]) {
      expect(ids.length).toBeGreaterThan(0);
      expect(ids.every((id) => id.endsWith("-2"))).toBe(true);
    }
  });

  it("swaps a task only for one with options", () => {
    expect(swapIds(choiceExam, ["log2-1", "trig3-1"])).toEqual([
      ["log2-2", "trig3-1"],
      ["log2-1", "log3-2"],
    ]);
  });
});

describe("the bank of an exam whose places have no topics", () => {
  it("follows the exam's topics", () => {
    const topics = searchBank(exam, {}).map((t) => t.topic);
    expect([...new Set(topics)]).toEqual(["trigonometry", "logarithms"]);
    expect(topics.lastIndexOf("trigonometry")).toBeLessThan(
      topics.indexOf("logarithms"),
    );
  });

  it("gives no topic a number", () => {
    expect(examOf(exam).numberOf("logarithms")).toBeNull();
    expect(taskFacts(exam, "log1-1").exam_position).toBeUndefined();
  });
});
