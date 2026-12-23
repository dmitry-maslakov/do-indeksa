import { clamp } from "es-toolkit";
import { dayMs } from "@/lib/dates";
import { visitGapMs } from "../rhythm";
import { masteredNow } from "../status/topic-status";
import type { Difficulty } from "../types";
import {
  countsAt,
  decay,
  guessRate,
  logitOf,
  sigmoid,
  slip,
  withGuess,
} from "./estimates";
import type { ExamProfile, TaskTerms } from "./profile";

export interface Trace {
  value: number;
  n: number;
  at: number;
}

export interface Counts {
  success: number;
  fail: number;
  at: number;
}

export interface TypeKnowledge {
  deviation: Trace;
  counts: Counts;
}

export interface TopicKnowledge extends TypeKnowledge {
  types: Map<string, TypeKnowledge>;
  answers: number;
  practicedAt: number;
  touched: boolean;
  hits: number;
  hitDays: Set<string>;
  hitTypes: Set<string>;
  ema: number;
  mastered: boolean;
}

export interface Knowledge {
  profile: ExamProfile;
  alpha: Trace;
  topics: Map<string, TopicKnowledge>;
  offsets: Record<Difficulty, number>;
  dontKnows: number;
  wrongChoices: number;
  failStreak: number;
  successStreak: number;
  misses: number;
  run: { topic: string; fails: number };
  visit?: { topic: string; at: number };
  opened: Set<string>;
}

export interface Moment {
  task: TaskTerms;
  topic: TopicKnowledge;
  type: TypeKnowledge;
  at: number;
  day: string;
}

const startAlpha = 0.3;

const rates = {
  alpha: { start: 0.3, slowdown: 0.08, floor: 0.08, limit: 4, keep: 1 },
  topic: { start: 0.4, slowdown: 0.1, floor: 0.08, limit: 3, keep: 0.99 },
  type: { start: 0.15, slowdown: 0.15, floor: 0.05, limit: 3, keep: 0.99 },
};

const rateRegrowMs = 45 * dayMs;

const stepLimit = 1.5;

const sureBound = 1e-4;

const streakBounds = { fail: 0.5, success: 0.99 };

const startEma = 0.5;

const emaRate = 0.3;

const trace = (value = 0): Trace => ({ value, n: 0, at: 0 });

const typeOf = (): TypeKnowledge => ({
  deviation: trace(),
  counts: { success: 0, fail: 0, at: 0 },
});

const topicOf = (types: string[]): TopicKnowledge => ({
  ...typeOf(),
  types: new Map(types.map((type) => [type, typeOf()])),
  answers: 0,
  practicedAt: -Infinity,
  touched: false,
  hits: 0,
  hitDays: new Set(),
  hitTypes: new Set(),
  ema: startEma,
  mastered: false,
});

export function initialKnowledge(profile: ExamProfile): Knowledge {
  const tasks = [...profile.terms.values()];
  return {
    profile,
    alpha: trace(startAlpha),
    topics: new Map(
      [...profile.topics.keys()].map((topic) => [
        topic,
        topicOf(tasks.filter((t) => t.topic === topic).map((t) => t.type)),
      ]),
    ),
    offsets: { 1: 0, 2: 0, 3: 0, 4: 0 },
    dontKnows: 0,
    wrongChoices: 0,
    failStreak: 0,
    successStreak: 0,
    misses: 0,
    run: { topic: "", fails: 0 },
    opened: new Set(),
  };
}

export const ongoing = ({ visit }: Knowledge, now: number) =>
  visit && now - visit.at < visitGapMs ? visit.topic : undefined;

function step(
  trace: Trace,
  gradient: number,
  weight: number,
  at: number,
  rate: (typeof rates)["alpha"],
) {
  const n = trace.n * decay(at - trace.at, rateRegrowMs);
  const size = Math.max(rate.start / (1 + rate.slowdown * n), rate.floor);
  const moved = (trace.value + size * gradient) * rate.keep;
  trace.value = clamp(moved, -rate.limit, rate.limit);
  trace.n = n + weight;
  trace.at = at;
}

export const sureOf = (knowledge: Knowledge, { task, at }: Moment) =>
  sigmoid(logitOf(knowledge, task, at) + knowledge.offsets[task.difficulty]);

export function learn(
  knowledge: Knowledge,
  moment: Moment,
  x: number,
  weight: number,
  guessed: boolean,
) {
  const sure = sureOf(knowledge, moment);
  const floor = guessed ? moment.task.guess * guessRate(knowledge) : 0;
  const p = clamp(withGuess(sure, floor), sureBound, 1 - sureBound);
  const slope = (1 - floor - slip) * sure * (1 - sure);
  const gradient = clamp(
    weight * ((x * slope) / p - ((1 - x) * slope) / (1 - p)),
    -stepLimit,
    stepLimit,
  );
  step(knowledge.alpha, gradient, weight, moment.at, rates.alpha);
  step(moment.topic.deviation, gradient, weight, moment.at, rates.topic);
  step(moment.type.deviation, gradient, weight, moment.at, rates.type);
}

export function count(
  { topic, type, at }: Moment,
  success: number,
  fail: number,
) {
  for (const target of [topic, type]) {
    const left = countsAt(target.counts, at);
    target.counts = {
      success: left.success + success,
      fail: left.fail + fail,
      at,
    };
  }
}

export function recordFirst(
  knowledge: Knowledge,
  { task, topic, at, day }: Moment,
  x: number,
  hard: boolean,
  unaided = false,
) {
  if (knowledge.run.topic !== task.topic)
    knowledge.run = { topic: task.topic, fails: 0 };
  if (!hard || x <= streakBounds.fail) {
    knowledge.failStreak += 1;
    knowledge.successStreak = 0;
    knowledge.misses += 1;
    knowledge.run.fails += 1;
  } else if (x >= streakBounds.success) {
    knowledge.successStreak += 1;
    knowledge.failStreak = 0;
  }
  const level = knowledge.profile.topics.get(task.topic)?.level ?? 0;
  if (task.difficulty >= level) {
    const hit = task.guess > 0 ? 1 - task.guess * guessRate(knowledge) : 1;
    topic.ema = (1 - emaRate) * topic.ema + emaRate * (unaided ? hit : 0);
    if (unaided) {
      topic.hits += 1;
      topic.hitDays.add(day);
      topic.hitTypes.add(task.type);
    }
  }
  topic.mastered = masteredNow(knowledge, task.topic, at);
}
