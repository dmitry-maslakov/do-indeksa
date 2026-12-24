import { dateIn, dayMs } from "@/lib/dates";
import type { Learning, TaskHistory } from "../state";
import type { Candidate, TryResult } from "../types";
import { isDue, isRepeat } from "./history";

export interface PickContext {
  learning: Learning;
  candidates: Candidate[];
  picked: Candidate[];
  now: number;
}

const repeatsAllowed = 2;

const repeatsWindow = 6;

const levelsAbove = 1;

const priority: Record<TryResult, number> = {
  wrong: 1,
  partlyRight: 0.75,
  helped: 0.5,
  clean: 0.25,
};

const overdueExtra = 0.2;

const overdueHalfMs = 7 * dayMs;

export function repeatScore(task: TaskHistory | undefined, now: number) {
  if (!task || !isDue(task, now)) return 0;
  const overdueMs = now - task.dueAt;
  return (
    priority[task.lastResult] +
    (overdueExtra * overdueMs) / (overdueMs + overdueHalfMs)
  );
}

const isNear = (difficulty: number, level: number) =>
  difficulty - level <= levelsAbove;

const repeatedToday = (task: TaskHistory, now: number) =>
  task.tries > 1 && dateIn(task.lastTryAt, task.tz) === dateIn(now, task.tz);

function levelAllows(
  { topic, difficulty }: Candidate,
  { learning, candidates, picked, now }: PickContext,
) {
  const level = learning.topics.get(topic)?.level;
  if (level === undefined || isNear(difficulty, level)) return true;
  const inTopic = (t: { topic: string }) => t.topic === topic;
  const nearDueLeft = candidates.some(
    (c) =>
      inTopic(c) &&
      isNear(c.difficulty, level) &&
      isDue(learning.tasks.get(c.taskId), now),
  );
  const farRepeatToday =
    [...learning.tasks.values()].some(
      (t) =>
        inTopic(t) && !isNear(t.difficulty, level) && repeatedToday(t, now),
    ) ||
    picked.some(
      (p) =>
        inTopic(p) &&
        !isNear(p.difficulty, level) &&
        isRepeat(p.taskId, learning, now),
    );
  return !nearDueLeft && !farRepeatToday;
}

export function repeatAllowed(candidate: Candidate, context: PickContext) {
  const { learning, picked, now } = context;
  const repeats = picked
    .slice(Math.max(0, picked.length + 1 - repeatsWindow))
    .filter((p) => isRepeat(p.taskId, learning, now));
  return repeats.length < repeatsAllowed && levelAllows(candidate, context);
}
