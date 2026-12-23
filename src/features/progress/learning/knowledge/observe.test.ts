import { describe, expect, it } from "vitest";
import { dateIn, minuteMs } from "@/lib/dates";
import type { LearningEvent } from "./events";
import { knowledgeOf } from "./observe";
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

const practised = (tries: [string, boolean][]) =>
  knowledgeOf(
    profile,
    tries.flatMap(([id, correct], i) => tried(id, correct, i)),
  );

describe("knowledgeOf", () => {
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
    expect(knowledgeOf(profile, tried("b1", true, 0)).visit).toEqual({
      topic: "b",
      at: minuteMs,
    });
    expect(knowledgeOf(profile, test).visit).toBeUndefined();
    expect(
      knowledgeOf(profile, [...test, ...tried("b3", true, 2)]).visit,
    ).toEqual({ topic: "b", at: 21 * minuteMs });
  });
});
