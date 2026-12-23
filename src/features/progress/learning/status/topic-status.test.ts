import { describe, expect, it } from "vitest";
import { dayMs } from "@/lib/dates";
import type { TopicKnowledge } from "../knowledge/knowledge";
import {
  alphaFor,
  candidate,
  knowledgeFor,
  start,
} from "../planner/learning.fixture";
import { masteredNow, topicStatus } from "./topic-status";

const topic = "logarithms";

interface Practice extends Partial<TopicKnowledge> {
  chance?: number;
  bankTypes?: string[];
  examIn?: number;
}

function practised({
  chance = 0.81,
  bankTypes = ["x", "y", "z"],
  examIn,
  ...state
}: Practice = {}) {
  const knowledge = knowledgeFor(
    bankTypes.map((type) => candidate(type, 3, type)),
    alphaFor(chance, 3),
  );
  if (examIn) knowledge.profile.dates = [start + examIn * dayMs];
  Object.assign(knowledge.topics.get(topic) as TopicKnowledge, {
    touched: true,
    answers: 5,
    hits: 3,
    hitTypes: new Set(["x", "y"]),
    hitDays: new Set(["2026-09-29", "2026-09-30"]),
    ema: 0.7,
    practicedAt: start,
    ...state,
  });
  return knowledge;
}

describe("masteredNow", () => {
  const mastered = (practice?: Practice) =>
    masteredNow(practised(practice), topic, start);

  it("masters a topic at the limits", () => {
    expect(mastered()).toBe(true);
  });

  it.each<[string, Practice]>([
    ["two right answers", { hits: 2 }],
    ["one task type", { hitTypes: new Set(["x"]) }],
    ["one day", { hitDays: new Set(["2026-09-30"]) }],
    ["weak recent results", { ema: 0.69 }],
    ["a low exam chance", { chance: 0.79 }],
  ])("does not master a topic on %s", (_, practice) => {
    expect(mastered(practice)).toBe(false);
  });

  it("asks for one type when the topic has no other", () => {
    expect(mastered({ bankTypes: ["x"], hitTypes: new Set(["x"]) })).toBe(true);
    expect(mastered({ bankTypes: ["x"], hitTypes: new Set() })).toBe(false);
  });

  it("keeps a mastered topic down to the lower limits", () => {
    const kept = { mastered: true, hits: 0, ema: 0.5, chance: 0.66 };
    expect(mastered(kept)).toBe(true);
    expect(mastered({ ...kept, ema: 0.49 })).toBe(false);
    expect(mastered({ ...kept, chance: 0.64 })).toBe(false);
  });
});

describe("topicStatus", () => {
  const statusOf = (practice: Practice, idleDays = 0) =>
    topicStatus(practised(practice), topic, start + idleDays * dayMs);

  it("starts with the first touch and warms up for three answers", () => {
    expect(statusOf({ touched: false, answers: 0 }).state).toBe("notStarted");
    expect(statusOf({ answers: 0 }).state).toBe("warming");
    expect(statusOf({ answers: 2 }).state).toBe("warming");
    expect(statusOf({ answers: 3 }).state).toBe("inProgress");
  });

  it("calls a topic almost mastered by its exam chance", () => {
    expect(statusOf({ chance: 0.81 }).almost).toBe(true);
    expect(statusOf({ chance: 0.79 }).almost).toBe(false);
    expect(statusOf({ chance: 0.81, mastered: true }).almost).toBe(false);
  });

  it.each([
    { idle: 21, chance: 0.81, examIn: 300, state: "mastered" },
    { idle: 22, chance: 0.81, examIn: 300, state: "review" },
    { idle: 11, chance: 0.81, examIn: 110, state: "mastered" },
    { idle: 12, chance: 0.81, examIn: 110, state: "review" },
    { idle: 7, chance: 0.81, examIn: 30, state: "mastered" },
    { idle: 8, chance: 0.81, examIn: 30, state: "review" },
    { idle: 10, chance: 0.79, examIn: 300, state: "mastered" },
    { idle: 11, chance: 0.79, examIn: 300, state: "review" },
    { idle: 1, chance: 0.66, examIn: 300, state: "mastered" },
    { idle: 1, chance: 0.64, examIn: 300, state: "inProgress" },
  ])(
    "is $state after $idle idle days at chance $chance, $examIn days before the exam",
    ({ idle, chance, examIn, state }) => {
      expect(statusOf({ mastered: true, chance, examIn }, idle).state).toBe(
        state,
      );
    },
  );
});
