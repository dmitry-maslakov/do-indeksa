import { maxBy } from "es-toolkit";
import { taskValue } from "./knowledge/task-value";
import { isDue, isRepeat } from "./repeats/history";
import {
  type PickContext,
  repeatAllowed,
  repeatScore,
} from "./repeats/repeat-rules";

export function pickTask(context: PickContext) {
  const { candidates, learning, now } = context;
  return maxBy(
    candidates.filter(
      (c) => !isRepeat(c.taskId, learning, now) || repeatAllowed(c, context),
    ),
    ({ taskId }) => {
      const task = learning.tasks.get(taskId);
      return (
        taskValue(learning.knowledge, taskId, isDue(task, now), now) +
        repeatScore(task, now)
      );
    },
  );
}
