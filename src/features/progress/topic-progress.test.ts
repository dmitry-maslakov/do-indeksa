import { describe, expect, it } from "vitest";
import { dayMs, hourMs } from "@/lib/dates";
import {
  initialKnowledge,
  type Knowledge,
  type TopicKnowledge,
} from "./learning/knowledge/knowledge";
import { examProfile } from "./learning/knowledge/profile";
import { history, start as now } from "./learning/planner/learning.fixture";
import type { Learning, TaskHistory } from "./learning/state";
import { topicStatus } from "./learning/status/topic-status";
import { isStuck, suggest } from "./topic-progress";

const topics = ["a", "b", "c"];

const profile = (papers: string[][] = []) =>
  examProfile({
    topics,
    tasks: topics.flatMap((topic) =>
      [1, 2, 3].map((difficulty) => ({
        id: `${topic}${difficulty}`,
        topic,
        type: "t",
        difficulty,
        options: 0,
        many: false,
        parts: 1,
      })),
    ),
    papers,
    dates: [],
  });

const practised = (knowledge: Knowledge, topic: string, over = {}) => {
  const state = knowledge.topics.get(topic) as TopicKnowledge;
  Object.assign(state, {
    touched: true,
    answers: 3,
    practicedAt: now - dayMs,
    ...over,
  });
};

const visited = (knowledge: Knowledge, topic: string, over = {}) => {
  practised(knowledge, topic, { practicedAt: now - hourMs, ...over });
  knowledge.visit = { topic, at: now - hourMs };
};

const learningOf = (
  knowledge: Knowledge,
  today: Record<string, number> = {},
  tasks: Record<string, TaskHistory> = {},
): Learning => ({
  knowledge,
  tasks: new Map(Object.entries(tasks)),
  topics: new Map(
    topics.map((topic) => [
      topic,
      {
        status: topicStatus(knowledge, topic, now),
        tasksToday: today[topic] ?? 0,
        level: 1,
      },
    ]),
  ),
});

describe("suggest", () => {
  it("starts a first visit at the first topic", () => {
    const knowledge = initialKnowledge(profile([["b3"], ["b2"]]));
    expect(suggest(learningOf(knowledge), now)).toEqual({
      topic: "a",
      reason: "first",
    });
  });

  it("names a topic not started yet as next once the student has practised", () => {
    const knowledge = initialKnowledge(profile([["b3"], ["b2"]]));
    practised(knowledge, "a");
    expect(suggest(learningOf(knowledge), now)).toEqual({
      topic: "b",
      reason: "next",
    });
  });

  it("halves a topic that had ten tasks today", () => {
    const knowledge = initialKnowledge(profile());
    practised(knowledge, "c");
    expect(suggest(learningOf(knowledge, { a: 9 }), now)?.topic).toBe("a");
    expect(suggest(learningOf(knowledge, { a: 10 }), now)?.topic).toBe("b");
  });

  it("brings back a mastered topic left too long", () => {
    const knowledge = initialKnowledge(profile());
    practised(knowledge, "c", {
      mastered: true,
      practicedAt: now - 30 * dayMs,
    });
    expect(suggest(learningOf(knowledge), now)).toEqual({
      topic: "c",
      reason: "review",
    });
  });

  it("calls a mastered topic practised an hour ago a review", () => {
    const knowledge = initialKnowledge(profile());
    visited(knowledge, "a", { mastered: true });
    knowledge.alpha.value = 3;
    expect(topicStatus(knowledge, "a", now).state).toBe("mastered");
    expect(suggest(learningOf(knowledge), now)).toEqual({
      topic: "a",
      reason: "review",
    });
  });

  it("offers the repeats that are due", () => {
    const knowledge = initialKnowledge(profile());
    for (const topic of topics) practised(knowledge, topic);
    for (const id of ["a1", "a2", "a3", "b1", "b2", "b3", "c1", "c2"])
      knowledge.opened.add(id);
    const due = { c3: history({ topic: "c", difficulty: 3 }) };
    const later = { c3: history({ topic: "c", dueAt: now + dayMs }) };
    knowledge.opened.add("c3");
    expect(suggest(learningOf(knowledge, {}, due), now)?.topic).toBe("c");
    expect(suggest(learningOf(knowledge, {}, later), now)?.topic).toBe("a");
  });

  it("calls a topic almost done when its exam chance reaches 0.8", () => {
    const knowledge = initialKnowledge(profile());
    practised(knowledge, "a");
    expect(suggest(learningOf(knowledge), now)).toEqual({
      topic: "a",
      reason: "started",
    });
    knowledge.alpha.value = 3;
    expect(suggest(learningOf(knowledge), now)).toEqual({
      topic: "a",
      reason: "almost",
    });
  });

  it("keeps the topic of the ongoing visit", () => {
    const knowledge = initialKnowledge(profile([["b3"], ["b2"]]));
    visited(knowledge, "a");
    expect(suggest(learningOf(knowledge), now)).toEqual({
      topic: "a",
      reason: "started",
    });
  });

  it("suggests the topic with the best tasks after a test", () => {
    const knowledge = initialKnowledge(profile([["b3"], ["b2"]]));
    for (const topic of topics)
      practised(knowledge, topic, { practicedAt: now - hourMs });
    expect(suggest(learningOf(knowledge), now)?.topic).toBe("b");
  });

  it("leaves the topic of the visit after five misses in a row in it", () => {
    const knowledge = initialKnowledge(profile([["b3"], ["b2"]]));
    visited(knowledge, "b");
    knowledge.run = { topic: "b", fails: 4 };
    expect(suggest(learningOf(knowledge), now)?.topic).toBe("b");
    knowledge.run = { topic: "b", fails: 5 };
    expect(suggest(learningOf(knowledge), now)).toMatchObject({
      reason: "change",
    });
    expect(suggest(learningOf(knowledge), now)?.topic).not.toBe("b");
  });

  it("doesn't count misses in the topic the student left", () => {
    const knowledge = initialKnowledge(profile([["b3"], ["b2"]]));
    visited(knowledge, "b");
    knowledge.failStreak = 8;
    knowledge.run = { topic: "b", fails: 1 };
    expect(suggest(learningOf(knowledge), now)).toEqual({
      topic: "b",
      reason: "started",
    });
  });

  it("leaves the topic of the visit once its tasks are worth little", () => {
    const knowledge = initialKnowledge(profile([["b3"], ["b2"]]));
    visited(knowledge, "a");
    for (const id of ["a1", "a2", "a3"]) knowledge.opened.add(id);
    expect(suggest(learningOf(knowledge), now)?.topic).toBe("b");
  });
});

describe("isStuck", () => {
  it("counts three misses in a row, only during the visit", () => {
    const knowledge = initialKnowledge(profile());
    visited(knowledge, "a");
    knowledge.misses = 2;
    expect(isStuck(knowledge, now)).toBe(false);
    knowledge.misses = 3;
    expect(isStuck(knowledge, now)).toBe(true);
    expect(isStuck(knowledge, now + dayMs)).toBe(false);
  });
});
