import "server-only";
import katex from "katex";
import { isBoxKind } from "@/features/catalog/answer/boxes";
import { type OptionLetter, pickedOf } from "@/features/catalog/answer/choice";
import { type TaskForm, taskForms } from "@/features/catalog/answer/forms";
import {
  isYesNo,
  type Kind,
  kindOf,
  type YesNo,
} from "@/features/catalog/answer/kinds";
import { getTask } from "@/features/catalog/tasks";
import { keepTex } from "@/lib/formula-html";

export type Shown =
  | { html: string }
  | { yesno: YesNo }
  | { letters: OptionLetter[] };

export interface PartAnswer {
  key: Shown;
  given?: Shown;
}

const latexToHtml = (latex: string) =>
  keepTex(katex.renderToString(latex, { throwOnError: false }));

function partAnswer(
  check: { expected: string; kind?: Kind | null },
  given: string | undefined,
): PartAnswer {
  const kind = kindOf(check);
  if (kind === "yesno" && isYesNo(check.expected))
    return {
      key: { yesno: check.expected },
      given: given && isYesNo(given) ? { yesno: given } : undefined,
    };
  const shown = (latex: string) => ({
    html: latexToHtml(isBoxKind(kind) ? latex.replaceAll(";", ", ") : latex),
  });
  return {
    key: shown(check.expected),
    given: given ? shown(given) : undefined,
  };
}

function answersOfTask(
  form: TaskForm,
  taskId: string,
  given: string[] = [],
): PartAnswer[] {
  const task = getTask(taskId, form);
  if (task?.choice) {
    const picked = pickedOf(given);
    return [
      {
        key: { letters: task.choice.correct },
        given: picked.length ? { letters: picked } : undefined,
      },
    ];
  }
  return (task?.check ?? []).map((check, i) =>
    partAnswer(check, given[i]?.trim() || undefined),
  );
}

export function formsOf(
  test: TaskForm,
  attempts: { taskId: string; keyRev: string }[],
) {
  const keys = new Map(attempts.map((a) => [a.taskId, a.keyRev]));
  return (taskId: string): TaskForm =>
    taskForms.find(
      (form) => getTask(taskId, form)?.keyRev === keys.get(taskId),
    ) ?? test;
}

export function answersOf(
  formOf: (taskId: string) => TaskForm,
  taskIds: string[],
  attempts: { taskId: string; answers: string[] }[],
) {
  const given = new Map(attempts.map((a) => [a.taskId, a.answers]));
  return Object.fromEntries(
    taskIds.map((taskId) => [
      taskId,
      answersOfTask(formOf(taskId), taskId, given.get(taskId)),
    ]),
  );
}
