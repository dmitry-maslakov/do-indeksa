export const answerForms = ["written", "choice"] as const;

export type AnswerForm = (typeof answerForms)[number];

interface Answerable {
  check: unknown[];
  choice: object | null;
  answer: string | null;
  keyRev: string;
  choiceRev: string | null;
}

export function inForm<T extends Answerable>(task: T, form: AnswerForm): T {
  const { check, choiceRev } = task;
  if (check.length === 0 || choiceRev === null) return task;
  return form === "choice"
    ? { ...task, check: [], answer: null, keyRev: choiceRev }
    : { ...task, choice: null };
}

export const servesTest = (
  answers: AnswerForm,
  task: { choice?: object | null } | undefined,
) => answers === "written" || Boolean(task?.choice);
