import { describe, expect, it } from "vitest";
import type { PartOutcome } from "@/db/columns";
import { dateIn, dayMs, minuteMs } from "@/lib/dates";
import type { LearningEvent } from "./events";
import { advance, startFold } from "./observe";
import { examProfile } from "./profile";

const profile = examProfile({
  topics: ["a", "b"],
  tasks: ["a", "b"].flatMap((topic) =>
    [1, 2, 3, 4].map((n) => ({
      id: `${topic}${n}`,
      topic,
      type: "t",
      difficulty: 2,
      options: 0,
      many: false,
      parts: 1,
    })),
  ),
  papers: [],
  dates: [],
});

const tried = (
  taskId: string,
  correct: boolean,
  i: number,
  test = false,
): LearningEvent[] => {
  const at = i * 10 * minuteMs;
  const base = { taskId, at, day: dateIn(at) };
  return [
    { ...base, kind: "open", test },
    {
      ...base,
      at: at + minuteMs,
      kind: "submit",
      outcomes: [correct ? "right" : "wrong"],
      correct,
    },
  ];
};

const right = {
  kind: "submit",
  outcomes: ["right"] as PartOutcome[],
  correct: true,
} as const;

const next = (
  taskId: string,
  i: number,
  step: typeof right | { kind: "reveal" },
): LearningEvent => {
  const at = i * 10 * minuteMs + 2 * minuteMs;
  return { taskId, at, day: dateIn(at), ...step };
};

const day = dayMs / (10 * minuteMs);

const practised = (tries: [string, boolean][]) =>
  advance(
    startFold(profile),
    tries.flatMap(([id, correct], i) => tried(id, correct, i)),
  );

describe("advance", () => {
  it("counts the misses in a row in the topic practised last", () => {
    const missed = practised([
      ["a1", false],
      ["a2", false],
      ["a3", false],
      ["b1", false],
    ]);
    expect(missed.failStreak).toBe(4);
    expect(missed.run).toEqual({ topic: "b", fails: 1 });
  });

  it("ends the misses of a topic with a right answer in it", () => {
    expect(
      practised([
        ["a1", false],
        ["a2", false],
        ["a3", true],
      ]).run,
    ).toEqual({ topic: "a", fails: 0 });
  });

  it("ends the visit with a test and starts it again with practice", () => {
    const test = [
      ...tried("b1", true, 0),
      ...tried("a1", false, 1, true),
      ...tried("b2", false, 1, true),
    ];
    expect(advance(startFold(profile), tried("b1", true, 0)).visit).toEqual({
      topic: "b",
      at: minuteMs,
    });
    expect(advance(startFold(profile), test).visit).toBeUndefined();
    expect(
      advance(startFold(profile), [...test, ...tried("b3", true, 2)]).visit,
    ).toEqual({ topic: "b", at: 21 * minuteMs });
  });

  it("keeps the visit when a solution is opened in the review of a test", () => {
    const practice = tried("b1", true, 0);
    const [open] = tried("a1", false, 1, true) as [LearningEvent];
    expect(
      advance(startFold(profile), [
        ...practice,
        open,
        next("a1", 1, { kind: "reveal" }),
      ]).visit,
    ).toEqual(advance(startFold(profile), practice).visit);
  });

  it("counts no miss for a task solved after a hint", () => {
    const hinted = ["a1", "a2", "a3", "a4", "b1"].flatMap((id, i) => {
      const [open, submit] = tried(id, true, i) as [
        LearningEvent,
        LearningEvent,
      ];
      return [open, { ...open, kind: "hint", n: 1 } as const, submit];
    });
    const knowledge = advance(startFold(profile), hinted);
    expect(knowledge.failStreak).toBe(5);
    expect(knowledge.misses).toBe(0);
    expect(knowledge.run.fails).toBe(0);
  });

  it("clears the misses with a right second try, but not after a reveal", () => {
    const missed = [
      ...tried("a1", false, 0),
      ...tried("a2", false, 1),
      ...tried("a3", false, 2),
    ];
    const solved = advance(startFold(profile), [
      ...missed,
      next("a3", 2, right),
    ]);
    expect(solved.misses).toBe(0);
    expect(solved.run).toEqual({ topic: "a", fails: 0 });
    const shown = advance(startFold(profile), [
      ...missed,
      next("a3", 2, { kind: "reveal" }),
      next("a3", 3, right),
    ]);
    expect(shown.misses).toBe(3);
    expect(shown.run).toEqual({ topic: "a", fails: 3 });
  });

  it("keeps the misses of a topic when a task of another one is solved", () => {
    const knowledge = advance(startFold(profile), [
      ...tried("b1", false, 0),
      ...tried("a1", false, 1),
      ...tried("a2", false, 2),
      next("b1", 3, right),
    ]);
    expect(knowledge.misses).toBe(0);
    expect(knowledge.run).toEqual({ topic: "a", fails: 2 });
  });

  it("starts the misses again with a new visit and after a test", () => {
    const missed = [...tried("a1", false, 0), ...tried("a2", false, 1)];
    const later = advance(startFold(profile), [
      ...missed,
      ...tried("a3", false, day),
    ]);
    expect(later.misses).toBe(1);
    expect(later.run).toEqual({ topic: "a", fails: 1 });
    const test = [
      ...tried("a1", false, 0, true),
      ...tried("a2", false, 0, true),
      ...tried("a3", false, 0, true),
    ];
    expect(
      advance(startFold(profile), [...test, ...tried("a4", false, 1)]).misses,
    ).toBe(1);
  });
});
