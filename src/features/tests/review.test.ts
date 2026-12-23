import { range } from "es-toolkit";
import { describe, expect, it } from "vitest";
import type { PartOutcome } from "@/db/columns";
import { costsOf } from "@/features/catalog/penalty";
import { minuteMs } from "@/lib/dates";
import { creditOf, review, reviewHref } from "./review";

const task = (taskId: string, topic: string) => ({
  taskId,
  number: 1,
  topic,
  points: 6,
  unit: "admission" as const,
  minutes: 24,
  scoring: "proportional" as const,
});

const tasks = [
  task("a", "logs"),
  task("b", "logs"),
  task("c", "trig"),
  task("d", "trig"),
];

describe("review", () => {
  const result = review(tasks, [
    {
      taskId: "a",
      outcomes: ["right"],
      correct: true,
      durationMs: 10 * minuteMs,
    },
    {
      taskId: "b",
      outcomes: ["right", "wrong"],
      correct: false,
      durationMs: 30 * minuteMs,
    },
    { taskId: "c", outcomes: ["wrong"], correct: false, durationMs: minuteMs },
  ]);

  it("is timed once a task took a minute", () => {
    expect(result.timed).toBe(true);
    const quick = (durationMs: number) =>
      review(tasks, [
        { taskId: "a", outcomes: ["right"], correct: true, durationMs },
      ]).timed;
    expect(quick(minuteMs - 1)).toBe(false);
    expect(quick(minuteMs)).toBe(true);
    expect(review(tasks, []).timed).toBe(false);
  });

  it("credits correct parts", () => {
    expect(result.score).toBe(9);
    expect(result.max).toBe(24);
    expect(result.correct).toBe(1);
  });

  it("marks segments", () => {
    expect(result.rows.map((r) => r.segment)).toEqual([
      "done",
      "partial",
      "error",
      "none",
    ]);
  });

  it("marks a task answered with nothing as without an answer", () => {
    const blank = review(tasks, [
      { taskId: "a", outcomes: ["empty", "empty"], correct: false },
      { taskId: "b", outcomes: ["empty", "wrong"], correct: false },
    ]);
    expect(blank.rows.map((r) => r.segment)).toEqual([
      "none",
      "error",
      "none",
      "none",
    ]);
  });

  it("sums the time spent", () => {
    expect(result.spentMs).toBe(41 * minuteMs);
  });
});

describe("review of a test with a penalty", () => {
  const etf = { wrong: { share: 0.16 }, blank: 0.5 };
  const points = [
    ...Array(2).fill(3),
    ...Array(5).fill(4),
    ...Array(6).fill(5),
    ...Array(5).fill(6),
    ...Array(2).fill(7),
  ];
  const places = points.map((worth, i) => ({
    ...task(`t${i + 1}`, "logs"),
    points: worth,
    costs: costsOf(etf, worth),
  }));
  const answer = (number: number, outcome: PartOutcome) => ({
    taskId: `t${number}`,
    outcomes: [outcome],
    correct: outcome === "right",
  });
  const wrong = [6, 12, 15, 17];
  const right = range(1, 18).filter((n) => !wrong.includes(n));
  const result = review(places, [
    ...right.map((n) => answer(n, "right")),
    ...wrong.map((n) => answer(n, "wrong")),
    answer(18, "dontKnow"),
    answer(19, "dontKnow"),
  ]);

  it("takes points off a wrong answer and a blank, not off a don't know", () => {
    expect(result.score).toBe(55.14);
    expect(result.max).toBe(100);
    expect([5, 18, 20].map((n) => result.rows[n - 1]?.earned)).toEqual([
      4, 0, -0.5,
    ]);
    expect(wrong.map((n) => result.rows[n - 1]?.earned)).toEqual([
      -0.64, -0.8, -0.96, -0.96,
    ]);
  });

  it("tallies the points by kind of answer and leaves empty kinds out", () => {
    expect(result.tally).toEqual([
      { segment: "done", count: 13, points: 59 },
      { segment: "error", count: 4, points: -3.36 },
      { segment: "dontKnow", count: 2, points: 0 },
      { segment: "none", count: 1, points: -0.5 },
    ]);
    expect(
      review(
        places,
        places.map((_, i) => answer(i + 1, "right")),
      ).tally,
    ).toHaveLength(1);
  });

  it("goes below zero", () => {
    expect(review(places, []).score).toBe(-10);
    const guessed = places.map((_, i) => answer(i + 1, "wrong"));
    expect(review(places, guessed).score).toBe(-16);
  });

  it("takes fixed points off whatever the task is worth", () => {
    const fon = { wrong: { points: 0.5 }, blank: 1 };
    const tasks = places
      .slice(0, 3)
      .map((place) => ({ ...place, costs: costsOf(fon, place.points) }));
    expect(
      review(tasks, [answer(1, "wrong"), answer(2, "dontKnow")]).score,
    ).toBe(-1.5);
  });

  it("gives nothing for a part of a task", () => {
    const [half] = review(places.slice(0, 1), [
      { taskId: "t1", outcomes: ["right", "wrong"], correct: false },
    ]).rows;
    expect(half).toMatchObject({ segment: "error", earned: -0.48 });
  });

  it("leaves a test without a penalty without a tally", () => {
    expect(review(tasks, [answer(1, "right")]).tally).toEqual([]);
  });
});

describe("reviewHref", () => {
  it("links to the first eight characters of the test id", () => {
    expect(reviewHref("0a1b2c3d-4e5f-6789-abcd-ef0123456789")).toBe(
      "/review/0a1b2c3d",
    );
  });
});

describe("creditOf", () => {
  it("credits the share of right parts", () => {
    expect(creditOf(["right"], 6, "proportional")).toBe(6);
    expect(creditOf(["right", "wrong"], 6, "proportional")).toBe(3);
    expect(creditOf(["right", "unreadable", "empty"], 6, "proportional")).toBe(
      2,
    );
    expect(creditOf([], 6, "proportional")).toBe(0);
  });

  it("credits a whole task only when every part is right", () => {
    expect(creditOf(["right", "right"], 5, "whole")).toBe(5);
    expect(creditOf(["right", "wrong", "right"], 5, "whole")).toBe(0);
    expect(creditOf([], 5, "whole")).toBe(0);
  });

  it("scores options marked and left unmarked correctly in proportion", () => {
    const marked = ["right", "wrong", "wrong", "right", "right"] as const;
    expect(creditOf([...marked], 5, "proportional")).toBe(3);
    expect(creditOf(["empty", "empty", "empty"], 5, "proportional")).toBe(0);
  });
});
