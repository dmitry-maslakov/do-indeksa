import { taskValue } from "../../knowledge/task-value";
import { isDue } from "../../repeats/history";
import type { Signal } from "../contracts";

export const examGain: Signal = {
  name: "examGain",
  score: ({ taskId }, { learning, now }) =>
    taskValue(
      learning.knowledge,
      taskId,
      isDue(learning.tasks.get(taskId), now),
      now,
    ),
};
