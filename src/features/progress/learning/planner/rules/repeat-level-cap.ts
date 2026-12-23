import { dateIn } from "@/lib/dates";
import { isDue, isRepeat } from "../../repeats/history";
import type { TaskHistory } from "../../state";
import type { PlanContext, Rule } from "../contracts";

const repeatLevelsAbove = 1;

const isNear = (difficulty: number, level: number) =>
  difficulty - level <= repeatLevelsAbove;

const repeatedToday = (task: TaskHistory, now: number) =>
  task.tries > 1 && dateIn(task.lastTryAt, task.tz) === dateIn(now, task.tz);

const nearDueLeft = (topic: string, level: number, context: PlanContext) =>
  context.candidates.some(
    (c) =>
      c.topic === topic &&
      isNear(c.difficulty, level) &&
      isDue(context.learning.tasks.get(c.taskId), context.now),
  );

const stretchedToday = (topic: string, level: number, context: PlanContext) =>
  [...context.learning.tasks.values()].some(
    (task) =>
      task.topic === topic &&
      !isNear(task.difficulty, level) &&
      repeatedToday(task, context.now),
  ) ||
  context.picked.some(
    (p) =>
      p.topic === topic &&
      !isNear(p.difficulty, level) &&
      isRepeat(p.taskId, context.learning, context.now),
  );

export const repeatLevelCap: Rule = {
  allows: ({ taskId, topic, difficulty }, context) => {
    const { learning, now } = context;
    const state = learning.topics.get(topic);
    if (!state || !isRepeat(taskId, learning, now)) return true;
    const { level } = state;
    return (
      isNear(difficulty, level) ||
      (!nearDueLeft(topic, level, context) &&
        !stretchedToday(topic, level, context))
    );
  },
};
