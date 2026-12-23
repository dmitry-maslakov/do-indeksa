import { describe, expect, it } from "vitest";
import { dayMs } from "@/lib/dates";
import { candidate, knowledgeFor } from "../planner/learning.fixture";
import { topicStatus } from "../status/topic-status";
import { daysLeft } from "./estimates";

const knowledgeWith = (dates: string[]) => {
  const knowledge = knowledgeFor([candidate("a", 3)], 3);
  knowledge.profile.dates = dates.map(Date.parse);
  return knowledge;
};

describe("daysLeft", () => {
  it.each([
    ["2026-06-29T23:00Z", 1 / 24],
    ["2026-06-30T09:00Z", 0],
    ["2026-07-01T00:00Z", 363],
    ["2027-04-30T00:00Z", 60],
    ["2027-06-29T12:00Z", 0],
    ["2027-06-30T00:00Z", 363],
  ])("at %s is %d for an exam on 30 June 2026", (now, days) => {
    const { profile } = knowledgeWith(["2026-06-30"]);
    expect(daysLeft(profile, Date.parse(now))).toBeCloseTo(days, 9);
  });

  it("counts to the earlier of two sittings until its day ends", () => {
    const { profile } = knowledgeWith(["2026-06-29", "2026-06-30"]);
    expect(daysLeft(profile, Date.parse("2026-06-29T12:00Z"))).toBe(0);
  });

  it("is 180 for an exam without dates", () => {
    const { profile } = knowledgeWith([]);
    expect(daysLeft(profile, Date.parse("2026-06-30"))).toBe(180);
  });
});

describe("the review of a mastered topic", () => {
  it.each(["2026-06-29T23:00Z", "2026-06-30T06:00Z"])(
    "is due after eight idle days at %s",
    (at) => {
      const now = Date.parse(at);
      const knowledge = knowledgeWith(["2026-06-30"]);
      const topic = knowledge.topics.get("logarithms");
      if (!topic) throw new Error("the topic is missing");
      Object.assign(topic, {
        touched: true,
        answers: 5,
        mastered: true,
        practicedAt: now - 8 * dayMs,
      });
      expect(topicStatus(knowledge, "logarithms", now).state).toBe("review");
    },
  );
});
