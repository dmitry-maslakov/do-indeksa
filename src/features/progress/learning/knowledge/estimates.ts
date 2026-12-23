import { clamp, sumBy } from "es-toolkit";
import { dayMs } from "@/lib/dates";
import type {
  Counts,
  Knowledge,
  TopicKnowledge,
  TypeKnowledge,
} from "./knowledge";
import type { ExamProfile, TaskTerms } from "./profile";

export const slip = 0.03;

const countsHalfLifeMs = 30 * dayMs;

export const topicGains = { success: 0.25, fail: -0.12 };

export const typeGains = { success: 0.2, fail: -0.12 };

const guessPrior = { rate: 0.6, weight: 3 };

const guessesPerWrong = 1.25;

const daysWithoutDate = 180;

const examYearMs = 364 * dayMs;

const chanceBounds = { low: 0.01, high: 0.99 };

export const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

export const decay = (sinceMs: number, halfLifeMs: number) =>
  0.5 ** (Math.max(sinceMs, 0) / halfLifeMs);

export function countsAt({ success, fail, at }: Counts, now: number) {
  const left = decay(now - at, countsHalfLifeMs);
  return { success: success * left, fail: fail * left };
}

const practiceTerm = (counts: Counts, now: number, gains = topicGains) => {
  const { success, fail } = countsAt(counts, now);
  return gains.success * Math.log1p(success) + gains.fail * Math.log1p(fail);
};

export const topicLogit = (
  knowledge: Knowledge,
  topic: TopicKnowledge,
  now: number,
) =>
  knowledge.alpha.value +
  topic.deviation.value +
  practiceTerm(topic.counts, now);

export const typeLogit = (type: TypeKnowledge | undefined, now: number) =>
  type ? type.deviation.value + practiceTerm(type.counts, now, typeGains) : 0;

export function logitOf(knowledge: Knowledge, task: TaskTerms, now: number) {
  const topic = knowledge.topics.get(task.topic);
  if (!topic) return -task.delta;
  return (
    topicLogit(knowledge, topic, now) +
    typeLogit(topic.types.get(task.type), now) -
    task.delta
  );
}

export const sureOf = (knowledge: Knowledge, task: TaskTerms, now: number) =>
  sigmoid(logitOf(knowledge, task, now) + knowledge.offsets[task.difficulty]);

export function guessRate({ wrongChoices, dontKnows }: Knowledge) {
  const guesses = wrongChoices * guessesPerWrong;
  return (
    (guesses + guessPrior.weight * guessPrior.rate) /
    (guesses + dontKnows + guessPrior.weight)
  );
}

export const withGuess = (sure: number, floor: number) =>
  floor + (1 - floor - slip) * sure;

export function chanceOf(knowledge: Knowledge, taskId: string, now: number) {
  const task = knowledge.profile.terms.get(taskId);
  if (!task) return 0;
  const chance = withGuess(
    sureOf(knowledge, task, now),
    task.guess * guessRate(knowledge),
  );
  return clamp(chance, chanceBounds.low, chanceBounds.high);
}

export function examChance(knowledge: Knowledge, topic: string, now: number) {
  const state = knowledge.topics.get(topic);
  const exam = knowledge.profile.topics.get(topic);
  if (!state || !exam) return 0;
  const base = topicLogit(knowledge, state, now);
  return sumBy(
    exam.types,
    ({ type, delta, weight }) =>
      (1 - slip) *
      sigmoid(base + typeLogit(state.types.get(type), now) - delta) *
      weight,
  );
}

export function daysLeft({ dates }: ExamProfile, now: number) {
  const last = dates.at(-1);
  if (last === undefined) return daysWithoutDate;
  const yearsPassed = Math.floor((now - last - dayMs) / examYearMs);
  const next =
    dates.find((date) => date + dayMs > now) ??
    last + (yearsPassed + 1) * examYearMs;
  return Math.max(next - now, 0) / dayMs;
}
