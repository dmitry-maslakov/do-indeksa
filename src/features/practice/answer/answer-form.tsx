"use client";

import { cn } from "cn";
import { useTranslations } from "next-intl";
import { useAction } from "next-safe-action/hooks";
import { type ReactNode, useRef, useState } from "react";
import { decides, type PartOutcome } from "@/db/columns";
import {
  fieldCount,
  type RenderedChoice,
} from "@/features/catalog/answer/choice";
import type { PartLabel } from "@/features/catalog/answer/parts";
import { checkAnswer, saveSkip } from "@/features/practice/actions";
import { useTaskSession } from "@/features/practice/session/task-session";
import { useExamPath } from "@/i18n/navigation";
import { queueEvent } from "@/lib/analytics-browser";
import {
  type ActionError,
  isOutdated,
  useErrorText,
} from "@/lib/use-error-text";
import { ActionBar } from "./action-bar";
import { AnswerField } from "./answer-field";
import { AnswerStatus } from "./answer-status";
import { ChoiceRetry } from "./choice-retry";
import { ChoiceField, type ChoiceResult } from "./field/choice-field";
import type { FieldState } from "./field/field-frame";
import { freshInput, takeInput, valueStats } from "./input-stats";
import { useKeptAnswer } from "./use-kept-answer";
import { verdictOf } from "./verdicts";

function choiceView(
  { correct, solved }: { correct: boolean; solved: (string | undefined)[] },
  shown: boolean,
  key: string[],
  values: string[],
  outcomes?: PartOutcome[],
): { value: string[]; result?: ChoiceResult } {
  if (correct)
    return { value: solved.map((text) => text ?? ""), result: "right" };
  if (shown) return { value: key, result: "shown" };
  return { value: values, result: outcomes };
}

interface AnswerFormProps {
  taskId: string;
  parts: PartLabel[];
  choice: RenderedChoice | null;
  unchecked: string[];
  answerValues: string[];
  afterCorrect?: ReactNode;
}

export function AnswerForm(props: AnswerFormProps) {
  const { round } = useTaskSession();
  return <SittingForm key={round} {...props} />;
}

function SittingForm({
  taskId,
  parts,
  choice,
  unchecked,
  answerValues,
  afterCorrect,
}: AnswerFormProps) {
  const t = useTranslations("Solve");
  const exam = useExamPath();
  const [error, setError] = useState<ActionError>();
  const { executeAsync, result } = useAction(checkAnswer, {
    onExecute: () => setError(undefined),
    onError: ({ error }) => setError(error),
  });
  const errorText = useErrorText();
  const help = useTaskSession();
  const [sending, setSending] = useState(false);
  const [checkedValues, setCheckedValues] = useState<string[]>();
  const answerId = useRef<string | null>(null);
  const stats = useRef(freshInput());
  const [values, setValues] = useState(() =>
    Array.from({ length: fieldCount({ parts, choice }) }, () => ""),
  );
  const edit = (next: string[]) => {
    answerId.current = null;
    help.note({ typed: next.join("").length, verdictShown: false });
    setValues(next);
  };
  const [kept, setKept] = useState<string[]>();
  useKeptAnswer(taskId, values, isOutdated(error), (values) => {
    setKept(values);
    edit(values);
  });

  const graded = result.data && !result.data.sitting ? result.data : undefined;
  const checked = checkedValues === values ? graded : undefined;
  const fields = parts.map((part, i) => ({
    part,
    id: `answer-${taskId}-${i}`,
  }));
  const grid = parts.length >= 2 && parts.every((p) => !p.caption);
  const filled = help.shown !== undefined;
  const { solved } = help;
  const fillOf = (i: number) =>
    solved[i] ?? (filled ? answerValues[i] : undefined);
  const stateOf = (i: number): FieldState => {
    if (solved[i] !== undefined) return "right";
    if (fillOf(i) !== undefined) return "shown";
    const outcome = checked?.outcomes[i] ?? "empty";
    return outcome === "dontKnow" ? "empty" : outcome;
  };
  const view = choiceView(
    help,
    filled,
    answerValues,
    values,
    checked?.outcomes,
  );
  const bar = {
    go: help.correct || filled,
    onSkip: () => {
      const recorded = help.recorded();
      const id = crypto.randomUUID();
      const skip = help.track(
        async (sessionId) =>
          (await saveSkip({ id, taskId, sessionId, exam }))?.data,
      );
      return recorded ? undefined : skip;
    },
    checked: Boolean(checked),
    disabled:
      sending || values.every((v) => !v.trim()) || checked?.correct === false,
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!answerId.current) {
          answerId.current = crypto.randomUUID();
          queueEvent("answer_input", {
            context: "practice",
            task_id: taskId,
            answer_client_id: answerId.current,
            fields: values.length,
            ...valueStats({ parts, choice }, values),
            ...takeInput(stats),
          });
        }
        const clientId = answerId.current;
        const answers = values.map((value, i) => fillOf(i) ?? value);
        setSending(true);
        help
          .track(async (sessionId) => {
            const data = (
              await executeAsync({ taskId, answers, sessionId, clientId, exam })
            )?.data;
            setCheckedValues(values);
            if (!data) return;
            if (data.sitting) {
              help.restore(data.sitting);
              return;
            }
            help.note({
              verdict: verdictOf(data.outcomes),
              verdictShown:
                decides(data.outcomes) && answerId.current === clientId,
            });
            help.solve(data.outcomes, answers);
            return data.sessionId;
          })
          .finally(() => setSending(false));
      }}
      className="mt-6 flex max-w-task flex-col gap-4 md:mt-8"
    >
      {choice ? (
        <ChoiceField
          id={`answer-${taskId}`}
          choice={choice}
          variant="solve"
          value={view.value}
          result={view.result}
          locked={help.correct || filled}
          stats={stats}
          onChange={edit}
        />
      ) : (
        <div
          className={cn(
            "flex flex-col gap-4",
            grid && "md:grid md:grid-cols-2",
          )}
        >
          {fields.map(({ part, id }, i) => (
            <AnswerField
              key={kept ? `${id}-kept` : id}
              id={id}
              index={i}
              name="answer"
              label={
                parts.length === 1
                  ? t("yourAnswer")
                  : t("answerPart", { number: i + 1 })
              }
              part={part}
              variant="solve"
              placeholder={
                part.letter || part.prefix
                  ? undefined
                  : `\\text{${t("placeholder")}}`
              }
              state={stateOf(i)}
              problem={checked?.problems[i]}
              locked={solved[i] !== undefined || filled}
              fill={fillOf(i)}
              defaultValue={kept?.[i]}
              stats={stats}
              onChange={(index, value) => edit(values.with(index, value))}
            />
          ))}
        </div>
      )}
      {unchecked.length > 0 && (
        <p className="-mt-1 text-subtle text-xs">
          {t("unchecked", { parts: unchecked.join(", ") })}
        </p>
      )}
      <AnswerStatus
        outcomes={checked?.outcomes}
        solved={
          choice
            ? Number(help.correct)
            : solved.filter((text) => text !== undefined).length
        }
        total={choice ? 1 : parts.length}
        note={
          choice &&
          checked?.correct === false && (
            <ChoiceRetry
              choice={choice}
              value={values}
              outcomes={checked.outcomes}
            />
          )
        }
      />
      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-3">
        <ActionBar {...bar} />
        {error && (
          <span role="alert" className="text-error-text">
            {errorText(error)}
          </span>
        )}
      </div>
      {graded?.correct && afterCorrect}
    </form>
  );
}
