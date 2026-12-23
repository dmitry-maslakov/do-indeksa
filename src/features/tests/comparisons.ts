import "server-only";
import katex from "katex";
import { isBoxKind } from "@/features/catalog/boxes";
import { type OptionLetter, pickedOf } from "@/features/catalog/choice";
import { type AnswerForm, answerForms } from "@/features/catalog/forms";
import {
  isYesNo,
  type Kind,
  kindOf,
  type YesNo,
} from "@/features/catalog/kinds";
import { getTask } from "@/features/catalog/tasks";

export type Shown =
  | { html: string }
  | { yesno: YesNo }
  | { letters: OptionLetter[] };

export interface PartAnswer {
  key: Shown;
  given?: Shown;
}

const macros = {
  "\\tg": "\\operatorname{tg}",
  "\\ctg": "\\operatorname{ctg}",
  "\\arctg": "\\operatorname{arctg}",
};

const latexToHtml = (latex: string) =>
  katex.renderToString(latex, {
    throwOnError: false,
    output: "html",
    macros,
  });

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
  form: AnswerForm,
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
  test: AnswerForm,
  attempts: { taskId: string; keyRev: string }[],
) {
  const keys = new Map(attempts.map((a) => [a.taskId, a.keyRev]));
  return (taskId: string): AnswerForm =>
    answerForms.find(
      (form) => getTask(taskId, form)?.keyRev === keys.get(taskId),
    ) ?? test;
}

export function answersOf(
  formOf: (taskId: string) => AnswerForm,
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
