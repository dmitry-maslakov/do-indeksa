export const taskForms = ["written", "choice"] as const;

export type TaskForm = (typeof taskForms)[number];

interface Answerable {
  check: unknown[];
  choice: object | null;
  answer: string | null;
  keyRev: string;
  choiceRev: string | null;
}

export function inForm<T extends Answerable>(task: T, form: TaskForm): T {
  const { check, choiceRev } = task;
  if (check.length === 0 || choiceRev === null) return task;
  return form === "choice"
    ? { ...task, check: [], answer: null, keyRev: choiceRev }
    : { ...task, choice: null };
}

export const servesTest = (
  answers: TaskForm,
  task: { choice?: object | null } | undefined,
) => answers === "written" || Boolean(task?.choice);
