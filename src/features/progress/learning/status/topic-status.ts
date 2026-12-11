import { clamp } from "es-toolkit";
import { dayMs } from "@/lib/dates";
import { daysLeft, examChance } from "../knowledge/estimates";
import type { Knowledge } from "../knowledge/knowledge";

export const topicStates = [
  "notStarted",
  "warming",
  "inProgress",
  "mastered",
  "review",
] as const;

export type TopicState = (typeof topicStates)[number];

export interface TopicStatus {
  state: TopicState;
  fill: number;
  almost: boolean;
}

const warmingAnswers = 3;

const masteredChance = 0.8;

const keptChance = 0.65;

const hitsNeeded = 3;

const typesNeeded = 2;

const daysNeeded = 2;

const emaNeeded = 0.7;

const emaKept = 0.5;

const reviewGap = { share: 0.12, minDays: 7, maxDays: 21 };

export const isMastered = (state: TopicState) =>
  state === "mastered" || state === "review";

export function masteredNow(knowledge: Knowledge, topic: string, now: number) {
  const state = knowledge.topics.get(topic);
  const types = knowledge.profile.topics.get(topic)?.types ?? [];
  if (!state) return false;
  const p = examChance(knowledge, topic, now);
  const reached =
    p >= masteredChance &&
    state.hits >= hitsNeeded &&
    state.hitTypes.size >=
      Math.min(typesNeeded, types.filter((t) => t.weight > 0).length || 1) &&
    state.hitDays.size >= daysNeeded &&
    state.ema >= emaNeeded;
  return reached || (state.mastered && p >= keptChance && state.ema >= emaKept);
}

const reviewGapMs = (knowledge: Knowledge, now: number) =>
  clamp(
    reviewGap.share * daysLeft(knowledge.profile, now),
    reviewGap.minDays,
    reviewGap.maxDays,
  ) * dayMs;

function stateOf(knowledge: Knowledge, topic: string, p: number, now: number) {
  const state = knowledge.topics.get(topic);
  if (!state || (!state.touched && state.answers === 0)) return "notStarted";
  if (state.answers < warmingAnswers) return "warming";
  if (!state.mastered) return "inProgress";
  const idle = now - state.practicedAt;
  const gap = reviewGapMs(knowledge, now);
  if (idle > gap || (idle > gap / 2 && p < masteredChance)) return "review";
  return p >= keptChance ? "mastered" : "inProgress";
}

export function topicStatus(
  knowledge: Knowledge,
  topic: string,
  now: number,
): TopicStatus {
  const fill = examChance(knowledge, topic, now);
  const state = stateOf(knowledge, topic, fill, now);
  return {
    state,
    fill,
    almost: !isMastered(state) && fill >= masteredChance,
  };
}
