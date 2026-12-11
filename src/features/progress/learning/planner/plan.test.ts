import { describe, expect, it } from "vitest";
import { defaultPolicy } from "../policy";
import type { Rule, Signal } from "./contracts";
import { candidate, learningAt, start as now } from "./learning.fixture";
import { plan } from "./plan";
import { signals } from "./signals/signals";

const easy = candidate("easy", 1);
const medium = candidate("medium", 2);
const hard = candidate("hard", 3);

const learning = learningAt(0, [easy, medium, hard]);

const prefers = (name: Signal["name"], taskIds: string[]): Signal => ({
  name,
  score: ({ taskId }) => (taskIds.includes(taskId) ? 1 : 0),
});

const varied: Signal = {
  name: "examGain",
  score: ({ difficulty }, { picked }) =>
    picked.at(-1)?.difficulty === difficulty ? 0 : 1,
};

describe("plan", () => {
  it("picks the highest total and names the largest contribution", () => {
    const picks = plan(
      [easy, medium, hard],
      learning,
      [
        prefers("examGain", ["easy", "medium"]),
        prefers("repeatDue", ["medium"]),
      ],
      2,
      {
        now,
        policy: {
          ...defaultPolicy,
          signalWeights: { examGain: 0.4, repeatDue: 0.5 },
        },
      },
    );
    expect(picks).toEqual([
      { candidate: medium, reason: "repeatDue" },
      { candidate: easy, reason: "examGain" },
    ]);
  });

  it("keeps the candidate order on a tie", () => {
    expect(
      plan([easy, medium], learning, [prefers("examGain", [])], 1, { now }),
    ).toEqual([{ candidate: easy, reason: "examGain" }]);
  });

  it("picks nothing without signals", () => {
    expect(plan([easy, medium], learning, [], 1, { now })).toEqual([]);
  });

  it("passes the candidates picked so far to the signals", () => {
    const again = candidate("again", 1);
    expect(
      plan([easy, again, medium], learning, [varied], 3, { now }).map(
        (p) => p.candidate.taskId,
      ),
    ).toEqual(["easy", "medium", "again"]);
    expect(
      plan([easy, medium], learning, [varied], 1, {
        now,
        picked: [candidate("before", 1)],
      }),
    ).toEqual([{ candidate: medium, reason: "examGain" }]);
  });

  it("leaves out what a rule vetoes, given the picks so far", () => {
    const again = candidate("again", 1);
    const oncePerLevel: Rule = {
      allows: ({ difficulty }, { picked }) =>
        !picked.some((p) => p.difficulty === difficulty),
    };
    expect(
      plan(
        [easy, again, medium],
        learning,
        [prefers("examGain", ["easy", "again"])],
        3,
        { now, rules: [oncePerLevel] },
      ).map((p) => p.candidate.taskId),
    ).toEqual(["easy", "medium"]);
  });

  it("stops at the size or when the candidates run out", () => {
    expect(
      plan([easy, medium, hard], learning, signals, 2, { now }),
    ).toHaveLength(2);
    expect(
      plan([easy, medium, hard], learning, signals, 5, { now }),
    ).toHaveLength(3);
    expect(plan([easy], learning, signals, 0, { now })).toEqual([]);
  });

  it("nudges toward harder tasks for a student who can take them", () => {
    const pool = [medium, hard];
    expect(plan(pool, learningAt(1.5, pool), signals, 1, { now })).toEqual([
      { candidate: hard, reason: "examGain" },
    ]);
    expect(plan(pool, learningAt(-1, pool), signals, 1, { now })).toEqual([
      { candidate: medium, reason: "examGain" },
    ]);
  });
});
