"use client";

import { useLocale, useTranslations } from "next-intl";
import { isNavigationError } from "next-safe-action";
import { useAction } from "next-safe-action/hooks";
import { useRef } from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";
import { RailPanel } from "@/components/rail";
import { dontKnow } from "@/features/catalog/answer/choice";
import { isAnswered } from "@/features/tests/state";
import type { UnfinishedTest } from "@/features/tests/test-sessions";
import { swapTask } from "@/features/variants/actions";
import type { ComposeMode } from "@/features/variants/custom/compose";
import { setId } from "@/features/variants/variant-id";
import type {
  ExamVariant,
  VariantTask as Task,
} from "@/features/variants/variants";
import { useExamPath } from "@/i18n/navigation";
import { navigationStarted } from "@/lib/analytics-browser";
import { focusInView, scrollToView } from "@/lib/focus-in-view";
import { useErrorText } from "@/lib/use-error-text";
import { LeftDialog } from "./left-dialog";
import { TestBar } from "./test-bar";
import { TestGhost } from "./test-ghost";
import { TestRail } from "./test-rail";
import { testKey, useTestStore } from "./test-store";
import { TestTask } from "./test-task";
import { useTestDraft } from "./use-test-draft";
import { recordSwap, useTestViews } from "./use-test-views";

const { answer, fill, swap } = useTestStore.getState();

export interface TestRunnerProps {
  variantId: string;
  kind: ExamVariant["kind"];
  tasks: Task[];
  minutes: number;
  title: string;
  code?: string;
  saved?: UnfinishedTest;
  swaps?: (string[] | undefined)[];
  fallback?: ComposeMode;
}

export function TestRunner({
  variantId,
  kind,
  tasks,
  minutes,
  title,
  code,
  saved,
  swaps,
  fallback,
}: TestRunnerProps) {
  const exam = useExamPath();
  const {
    testKey: key,
    test,
    left,
    ...draft
  } = useTestDraft(exam, variantId, tasks, saved);
  const t = useTranslations("Exam");
  const locale = useLocale();
  const errorText = useErrorText();
  const { executeAsync: swapTasks } = useAction(swapTask, {
    onError: ({ error }) => toast.error(errorText(error)),
  });
  const { goTo, recordInput, stats } = useTestViews(
    { testKey: key, variantId, kind, tasks, minutes, saved, fallback },
    test?.testId,
  );
  const heading = useRef<HTMLHeadingElement>(null);
  const pick = (index: number, nav: "bar" | "rail") => {
    flushSync(() => goTo(index, nav));
    scrollToView(heading.current);
  };
  const step = (index: number, nav: "prev" | "next") => {
    flushSync(() => goTo(index, nav));
    focusInView(heading.current);
  };
  const onAnswer = (part: number, value: string) => answer(key, part, value);

  if (left) {
    return (
      <>
        <TestGhost />
        <LeftDialog
          test={left}
          tasks={tasks.length}
          onContinue={draft.resume}
          onRestart={() => draft.restart(left)}
        />
      </>
    );
  }

  const task = test && tasks[test.current];
  if (!test || !task) {
    return <TestGhost />;
  }

  const answers = test.answers[test.current] ?? [];
  const swapTo = isAnswered(answers) ? undefined : swaps?.[test.current];
  const onSwap = swapTo
    ? () => {
        const to = testKey(exam, setId(swapTo));
        navigationStarted("replace");
        swapTasks({ taskIds: swapTo, locale, exam }).catch((error) => {
          const { tests } = useTestStore.getState();
          if (!isNavigationError(error) || !tests[key]) return;
          swap(key, to, swapTo);
          recordSwap({
            test_session_id: test.testId,
            to_test_session_id: useTestStore.getState().tests[to]?.testId,
            position: test.current + 1,
            from_task_id: task.taskId,
            to_task_id: swapTo[test.current],
          });
        });
      }
    : undefined;
  const rail = {
    title,
    test,
    timing: { ...test, minutes },
    tasks,
    pending: draft.pending,
    onSkip: (blanks: number[]) => fill(key, blanks, [dontKnow]),
    onFinish: () => {
      recordInput();
      navigationStarted("push");
      draft.finish();
    },
  };

  return (
    <div inert={draft.pending} className="contents">
      <TestBar {...rail} onGo={(i) => pick(i, "bar")} />
      <div className="flex items-start gap-14">
        <RailPanel label={t("tasks")}>
          <TestRail {...rail} code={code} onGo={(i) => pick(i, "rail")} />
        </RailPanel>
        <div className="flex min-w-0 max-w-task flex-1 flex-col">
          {fallback && (
            <p className="pt-4.5 text-sm md:pt-3.5">{t("fallback")}</p>
          )}
          <TestTask
            task={task}
            answers={answers}
            first={test.current === 0}
            last={test.current === tasks.length - 1}
            stats={stats}
            heading={heading}
            onSwap={onSwap}
            onAnswer={onAnswer}
            onPick={(sent) => fill(key, [test.current], sent)}
            onPrev={() => step(test.current - 1, "prev")}
            onNext={() => step(test.current + 1, "next")}
          />
        </div>
      </div>
    </div>
  );
}
