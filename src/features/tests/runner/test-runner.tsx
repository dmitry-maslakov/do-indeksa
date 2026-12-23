"use client";

import { attemptAsync } from "es-toolkit";
import { useLocale, useTranslations } from "next-intl";
import { isNavigationError } from "next-safe-action";
import { useAction } from "next-safe-action/hooks";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";
import { RailPanel } from "@/components/rail";
import { dontKnow, fieldCount } from "@/features/catalog/choice";
import { discardTest, saveTest, submitTest } from "@/features/tests/actions";
import { reviewHref } from "@/features/tests/review";
import { answeredCount, isAnswered, isLeft } from "@/features/tests/state";
import type { UnfinishedTest } from "@/features/tests/test-sessions";
import { swapTask } from "@/features/variants/actions";
import type { ComposeMode } from "@/features/variants/custom/compose";
import { setId } from "@/features/variants/variant-id";
import type {
  ExamVariant,
  VariantTask as Task,
} from "@/features/variants/variants";
import { useExamPath, useRouter } from "@/i18n/navigation";
import { navigationStarted, queueEvent } from "@/lib/analytics-browser";
import { localTimeZone, secondMs } from "@/lib/dates";
import { focusInView, scrollToView } from "@/lib/focus-in-view";
import {
  type ActionError,
  isOutdated,
  isTransient,
  useErrorText,
} from "@/lib/use-error-text";
import { LeftDialog } from "./left-dialog";
import { TestBar } from "./test-bar";
import { TestGhost } from "./test-ghost";
import { TestRail } from "./test-rail";
import {
  inOrder,
  isSameEdit,
  type LocalTest,
  testKey,
  useTestHydrated,
  useTestStore,
  visitsAt,
} from "./test-store";
import { TestTask } from "./test-task";
import { recordSwap, useTestViews } from "./use-test-views";

const {
  start,
  answer,
  fill,
  restore,
  recheck,
  resume,
  seen,
  accept,
  merge,
  swap,
  renew,
  clear,
} = useTestStore.getState();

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

const payload = (variantId: string, test: LocalTest) => ({
  id: test.testId,
  variantId,
  startedAt: test.startedAt,
  draft: { answers: test.answers, visits: visitsAt(test, Date.now()) },
  revision: test.revision,
  taskIds: test.taskIds,
});

const failed = (
  kind: "test_save" | "test_finish" | "test_discard",
  error?: ActionError,
) => {
  const isReceived = !error?.thrownError || isOutdated(error);
  queueEvent("request_failed", {
    kind,
    reason: isReceived ? "server" : navigator.onLine ? "network" : "offline",
  });
};

const draftSaveMs = 1.5 * secondMs;
const draftRepeatMs = 10 * secondMs;

const maxSends = 3;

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
  const hydrated = useTestHydrated();
  const exam = useExamPath();
  const key = testKey(exam, variantId);
  const kept = useTestStore((s) => s.tests[key]);
  const taskIds = tasks.map((task) => task.taskId);
  const test = kept && inOrder(kept, taskIds);
  const placed = test === kept;
  const t = useTranslations("Exam");
  const errors = useTranslations("Errors");
  const locale = useLocale();
  const errorText = useErrorText();
  const router = useRouter();
  const finishing = useRef<string>(undefined);
  const [waiting, setWaiting] = useState(false);
  const onFinishFailed = (error?: ActionError) => {
    finishing.current = undefined;
    failed("test_finish", error);
    toast.error(t("finishFailed"), {
      description: errorText(error),
      ...(isOutdated(error) && {
        id: "outdated",
        duration: Number.POSITIVE_INFINITY,
        action: { label: errors("reload"), onClick: () => location.reload() },
      }),
    });
  };
  const { executeAsync: submit, isPending: pending } = useAction(submitTest, {
    onError: ({ error }) => onFinishFailed(error),
  });
  const { execute: discard } = useAction(discardTest, {
    onError: ({ error }) => failed("test_discard", error),
  });
  const { executeAsync: swapTasks } = useAction(swapTask, {
    onError: ({ error }) => toast.error(errorText(error)),
  });
  const fields = { taskIds, parts: tasks.map(fieldCount) };
  const stored = () => useTestStore.getState().tests[key];
  const [leftId, setLeftId] = useState<string>();
  const left = test !== undefined && test.testId === leftId;
  const settle = useEffectEvent((latest: LocalTest) => {
    if (!isLeft(latest, Date.now())) return false;
    if (answeredCount(latest) > 0) {
      setLeftId(latest.testId);
      return true;
    }
    clear(key, latest);
    start(key, fields);
    return true;
  });
  const opened = useRef<UnfinishedTest>(undefined);
  const open = useEffectEvent((server: UnfinishedTest | undefined) => {
    if (server && server !== opened.current) restore(key, taskIds, server);
    opened.current = server;
    start(key, fields);
    recheck(key, server?.id);
    const latest = stored();
    if (latest) settle(latest);
  });
  useEffect(() => {
    if (hydrated || !placed) open(saved);
  }, [hydrated, placed, saved]);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    finishing.current = undefined;
    return () => {
      mounted.current = false;
    };
  }, []);
  const saves = useRef(Promise.resolve());
  const failure = useRef<{ sent: LocalTest; error: ActionError }>(undefined);
  const save = useEffectEvent(async () => {
    for (let sends = 0; sends < maxSends; sends++) {
      const sent = stored();
      if (!sent?.unsaved || finishing.current === sent.testId || settle(sent))
        return;
      const last = failure.current;
      const isRepeat = last !== undefined && isSameEdit(last.sent, sent);
      if (isRepeat && !isTransient(last.error)) return;
      const [thrownError, result] = await attemptAsync(() =>
        saveTest({ ...payload(variantId, sent), exam }),
      );
      const data = result?.data;
      if (!data) {
        const error = { thrownError, serverError: result?.serverError };
        if (!isRepeat) failed("test_save", error);
        failure.current = { sent, error };
        return;
      }
      if (data.state === "saved") {
        accept(key, sent, data.revision);
        return;
      }
      if (data.state === "reviewed") {
        if (!mounted.current) return;
        clear(key, sent);
        if (stored()) return;
        finishing.current = sent.testId;
        router.replace(reviewHref(sent.testId));
        return;
      }
      if (data.state === "stale") merge(key, sent, data.test);
      else renew(key, sent.testId);
    }
  });
  const queueSave = useEffectEvent(() => {
    saves.current = saves.current
      .then(() => save())
      .catch((thrownError) => failed("test_save", { thrownError }));
    return saves.current;
  });
  const check = useEffectEvent(() => {
    if (finishing.current) return;
    const latest = stored();
    if (latest) settle(latest);
    else start(key, fields);
  });
  useEffect(() => {
    if (!hydrated || left) return;
    const leave = () => {
      const test = useTestStore.getState().tests[key];
      if (test && !isLeft(test, Date.now())) seen(key);
      queueSave();
    };
    const back = () => {
      if (document.visibilityState === "visible") check();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") leave();
      else back();
    };
    const id = setInterval(back, secondMs);
    document.addEventListener("visibilitychange", onVisibility);
    addEventListener("pagehide", leave);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
      removeEventListener("pagehide", leave);
      queueSave();
    };
  }, [key, hydrated, left]);
  useEffect(() => {
    if (!test?.unsaved || left) return;
    let active = true;
    const send = async () => {
      await queueSave();
      if (active) id = setTimeout(send, draftRepeatMs);
    };
    let id = setTimeout(send, draftSaveMs);
    return () => {
      active = false;
      clearTimeout(id);
    };
  }, [test, left]);
  const { goTo, recordInput, stats } = useTestViews(
    { testKey: key, variantId, kind, tasks, minutes, saved, fallback },
    hydrated ? test?.testId : undefined,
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

  if (left && test) {
    return (
      <>
        <TestGhost />
        <LeftDialog
          test={test}
          tasks={tasks.length}
          onContinue={() => {
            resume(key);
            setLeftId(undefined);
          }}
          onRestart={() => {
            discard({ id: test.testId });
            clear(key, test);
            start(key, fields);
            setLeftId(undefined);
          }}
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
  const finish = async () => {
    finishing.current = test.testId;
    setWaiting(true);
    await saves.current;
    setWaiting(false);
    for (let sends = 0; sends < maxSends; sends++) {
      const sent = stored();
      finishing.current = sent?.testId;
      if (!sent) return;
      const { data } = await submit({
        ...payload(variantId, sent),
        tz: localTimeZone(),
        locale,
        exam,
      }).catch((error) => {
        if (isNavigationError(error)) clear(key, sent);
        throw error;
      });
      if (!data) return;
      if (data.state === "stale") merge(key, sent, data.test);
      else renew(key, sent.testId);
    }
    onFinishFailed();
  };
  const rail = {
    title,
    test,
    timing: { ...test, minutes },
    tasks,
    pending: pending || waiting,
    onSkip: (blanks: number[]) => fill(key, blanks, [dontKnow]),
    onFinish: () => {
      recordInput();
      navigationStarted("push");
      finish().catch(() => undefined);
    },
  };

  return (
    <div inert={rail.pending} className="contents">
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
