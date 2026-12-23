import { dayMs } from "@/lib/dates";
import { isDue } from "../../repeats/history";
import type { TryResult } from "../../types";
import type { Signal } from "../contracts";

const repeatPriority: Record<TryResult, number> = {
  wrong: 1,
  partlyRight: 0.75,
  helped: 0.5,
  clean: 0.25,
};

const overdueExtra = 0.2;

const overdueHalfMs = 7 * dayMs;

export const repeatDue: Signal = {
  name: "repeatDue",
  score: ({ taskId }, { learning, now }) => {
    const task = learning.tasks.get(taskId);
    if (!task || !isDue(task, now)) return 0;
    const overdueMs = now - task.dueAt;
    return (
      repeatPriority[task.lastResult] +
      (overdueExtra * overdueMs) / (overdueMs + overdueHalfMs)
    );
  },
};
