import { clamp, minBy, sumBy, uniqBy } from "es-toolkit";
import { type Difficulty, difficulties } from "../types";
import {
  countsAt,
  daysLeft,
  guessRate,
  sigmoid,
  slip,
  topicGains,
  topicLogit,
  typeGains,
  typeLogit,
  withGuess,
} from "./estimates";
import type { Counts, Knowledge } from "./knowledge";
import { labelDeltas } from "./profile";

const target = {
  chance: 0.72,
  perFail: 0.05,
  fails: 3,
  perSuccess: 0.03,
  freeSuccesses: 3,
  successes: 6,
  low: 0.6,
  high: 0.88,
};

const steepestSlope = 0.25;

const band = { width: 0.11, low: 0.35, high: 0.94, outside: 0.05 };

const failLearning = 0.05;

const horizonDays = 120;

const repeatBonus = 1.15;

const lateDays = 30;

const lateEasy = 0.7;

export function targetOf({ failStreak, successStreak }: Knowledge) {
  const shift =
    target.perFail * Math.min(failStreak, target.fails) -
    target.perSuccess *
      Math.max(
        0,
        Math.min(successStreak, target.successes) - target.freeSuccesses,
      );
  return clamp(target.chance + shift, target.low, target.high);
}

export function fittingDifficulty(
  knowledge: Knowledge,
  topic: string,
  now: number,
): Difficulty {
  const state = knowledge.topics.get(topic);
  const base = state ? topicLogit(knowledge, state, now) : 0;
  const aim = targetOf(knowledge);
  return (
    minBy(difficulties, (d) =>
      Math.abs(
        (1 - slip) * sigmoid(base + knowledge.offsets[d] - labelDeltas[d]) -
          aim,
      ),
    ) ?? difficulties[0]
  );
}

export const freshTasks = ({ profile, opened }: Knowledge) =>
  uniqBy(
    [...profile.tasks].filter(([id]) => !opened.has(id)),
    ([, task]) => task.group,
  ).map(([id]) => id);

export const groupOf = ({ profile }: Knowledge, taskId: string) =>
  profile.tasks.get(taskId)?.group ?? taskId;

export function taskValue(
  knowledge: Knowledge,
  taskId: string,
  repeat: boolean,
  now: number,
) {
  const { profile } = knowledge;
  const task = profile.tasks.get(taskId);
  const exam = task && profile.topics.get(task.topic);
  const topic = task && knowledge.topics.get(task.topic);
  if (!task || !exam || !topic) return 0;
  const base = topicLogit(knowledge, topic, now);
  const sure = sigmoid(
    base + typeLogit(topic.types.get(task.type), now) - task.delta,
  );
  const p = withGuess(sure, task.guess * guessRate(knowledge));
  const gainOf = (counts: Counts | undefined, gain: number) => {
    if (!counts) return 0;
    const { success, fail } = countsAt(counts, now);
    return (
      gain * (Math.log1p(success + task.credit * sure) - Math.log1p(success)) +
      failLearning * (Math.log1p(fail + 1 - sure) - Math.log1p(fail))
    );
  };
  const topicGain = gainOf(topic.counts, topicGains.success);
  const typeGain = gainOf(
    topic.types.get(task.type)?.counts,
    typeGains.success,
  );
  const exact = sumBy(exam.types, ({ type, delta, weight }) => {
    const z = base + typeLogit(topic.types.get(type), now) - delta;
    const own = type === task.type ? typeGain : 0;
    return (sigmoid(z + topicGain + own) - sigmoid(z)) * weight;
  });
  const flat =
    steepestSlope *
    (topicGain * sumBy(exam.types, (t) => t.weight) +
      typeGain *
        sumBy(exam.types, (t) => (t.type === task.type ? t.weight : 0)));
  const left = daysLeft(profile, now);
  const horizon = Math.min(left / horizonDays, 1);
  const gain = exam.weight * ((1 - horizon) * exact + horizon * flat);
  const fit =
    Math.exp(-0.5 * ((p - targetOf(knowledge)) / band.width) ** 2) *
    (p < band.low || p > band.high ? band.outside : 1);
  const late =
    left < lateDays && task.difficulty < exam.level - 1 ? lateEasy : 1;
  return (gain / task.minutes) * (repeat ? repeatBonus : 1) * fit * late;
}
