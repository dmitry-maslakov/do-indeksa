import { isRight } from "@/db/columns";
import {
  type GradedTask,
  gradeTask,
  refusalOf,
} from "@/features/catalog/answer/checker";
import { isAnswered } from "./state";

export function gradeTest(
  tasks: (GradedTask & { taskId: string })[],
  answers: string[][],
) {
  return tasks.map((task, i) => {
    const given = answers[i] ?? [];
    const graded = gradeTask(task, given);
    const outcomes = graded.map((g) => g.outcome);
    return {
      taskId: task.taskId,
      answers: given,
      outcomes,
      reasons: graded.map(refusalOf),
      correct: outcomes.every(isRight),
      answered: isAnswered(given),
    };
  });
}
