"use client";

import { ArrowRightIcon, RefreshCwIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import { MathHtml } from "@/components/math-html";
import { Button } from "@/components/ui/button";
import { BottomActions } from "@/features/practice/answer/action-bar";
import { AnswerField } from "@/features/practice/answer/answer-field";
import { ChoiceField } from "@/features/practice/answer/field/choice-field";
import type { InputStats } from "@/features/practice/answer/input-stats";
import type { VariantTask as Task } from "@/features/variants/variants";

interface TestTaskProps {
  task: Task;
  answers: string[];
  first: boolean;
  last: boolean;
  stats: RefObject<InputStats>;
  heading: RefObject<HTMLHeadingElement | null>;
  onSwap?: () => void;
  onAnswer: (part: number, value: string) => void;
  onPick: (sent: string[]) => void;
  onPrev: () => void;
  onNext: () => void;
}

function TestFields({
  task,
  answers,
  stats,
  onAnswer,
}: Pick<TestTaskProps, "task" | "answers" | "stats" | "onAnswer">) {
  const solve = useTranslations("Solve");
  const shown = useRef([...answers]);
  const [reset, setReset] = useState(0);
  useLayoutEffect(() => {
    const isShown = task.parts.every(
      (_, i) => (answers[i] ?? "") === (shown.current[i] ?? ""),
    );
    if (isShown) return;
    shown.current = [...answers];
    setReset((n) => n + 1);
  }, [answers, task]);

  return task.parts.map((part, i) => {
    const id = `answer-${task.taskId}-${i}`;
    return (
      <AnswerField
        key={`${id}-${reset}`}
        id={id}
        index={i}
        name="answer"
        label={
          task.parts.length === 1
            ? solve("yourAnswer")
            : solve("answerPart", { number: i + 1 })
        }
        part={part}
        variant="test"
        defaultValue={answers[i]}
        stats={stats}
        onChange={(index, value) => {
          shown.current[index] = value;
          onAnswer(index, value);
        }}
      />
    );
  });
}

export function TestTask({
  task,
  answers,
  first,
  last,
  stats,
  heading,
  onSwap,
  onAnswer,
  onPick,
  onPrev,
  onNext,
}: TestTaskProps) {
  const t = useTranslations("Test");
  const solve = useTranslations("Solve");

  return (
    <article className="flex flex-col pt-4.5 md:pt-3.5">
      <div className="flex min-h-5 items-center gap-1 text-[13px] text-subtle">
        <h2
          ref={heading}
          tabIndex={-1}
          className="tracking-normal outline-offset-4"
        >
          {t("meta", {
            number: task.number,
            points: task.points,
            unit: task.unit,
            topic: task.topicName,
          })}
        </h2>
        {onSwap && (
          <button
            type="button"
            onClick={onSwap}
            aria-label={t("swap", { number: task.number })}
            className="-my-1.5 flex size-8 items-center justify-center rounded-lg outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <RefreshCwIcon className="size-3.5" />
          </button>
        )}
      </div>
      <MathHtml
        html={task.statement}
        className="mt-3 text-task md:mt-5.5 md:text-xl md:leading-relaxed [&_strong]:font-semibold"
      />
      {task.choice ? (
        <div className="mt-5.5 md:mt-8">
          <ChoiceField
            id={`answer-${task.taskId}`}
            choice={task.choice}
            variant="test"
            value={answers}
            stakes={
              task.costs && {
                points: task.points,
                unit: task.unit,
                ...task.costs,
              }
            }
            stats={stats}
            onChange={onPick}
          />
        </div>
      ) : (
        <>
          <div className="mt-5.5 grid gap-3.5 md:mt-8 md:grid-cols-2 md:gap-x-4 md:gap-y-4.5">
            <TestFields
              key={task.taskId}
              task={task}
              answers={answers}
              stats={stats}
              onAnswer={onAnswer}
            />
          </div>
          <p className="mt-3 text-[13px] text-subtle">{t("answerHint")}</p>
        </>
      )}
      <div className="md:mt-8 md:flex md:items-center md:gap-6">
        <BottomActions>
          <Button
            variant="ghost"
            size="pill"
            disabled={first}
            onClick={onPrev}
            className="flex-1 text-subtle hover:text-foreground md:order-2 md:flex-none md:bg-transparent md:px-0"
          >
            {t("prev")}
          </Button>
          {!last && (
            <Button
              variant="lime"
              size="pill"
              onClick={onNext}
              className="flex-[1.8] md:order-1 md:flex-none"
            >
              <span className="md:hidden">{solve("next")}</span>
              <span className="hidden md:inline">{solve("nextTask")}</span>
              <ArrowRightIcon />
            </Button>
          )}
        </BottomActions>
      </div>
    </article>
  );
}
