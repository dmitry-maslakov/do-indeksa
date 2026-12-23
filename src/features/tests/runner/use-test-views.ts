import { attempt } from "es-toolkit";
import { useEffect, useEffectEvent, useRef } from "react";
import { fieldCount } from "@/features/catalog/choice";
import {
  freshInput,
  takeInput,
  valueStats,
} from "@/features/practice/answer/input-stats";
import { answeredCount, elapsedMs, overtimeAt } from "@/features/tests/state";
import type { UnfinishedTest } from "@/features/tests/test-sessions";
import type { VariantTask } from "@/features/variants/variants";
import {
  type BrowserEvents,
  flush,
  queueEvent,
  takeIntent,
} from "@/lib/analytics-browser";
import { useTestStore } from "./test-store";

type Started = BrowserEvents["test_started"];
type Entry = Partial<Pick<Started, "via" | "placement">>;
type Nav = BrowserEvents["test_task_viewed"]["nav"];
type Exit = BrowserEvents["test_left"]["exit"];

interface ViewedTest {
  testKey: string;
  variantId: string;
  kind: Started["variant_kind"];
  tasks: VariantTask[];
  minutes: number;
  saved?: UnfinishedTest;
  fallback?: Started["fallback"];
}

const swapKey = "swapped-test";
const leftAt = new Map<string, number>();

const testOf = (testKey: string) => useTestStore.getState().tests[testKey];

export function recordSwap(swapped: BrowserEvents["test_task_swapped"]) {
  queueEvent("test_task_swapped", swapped);
  attempt(() =>
    sessionStorage.setItem(swapKey, swapped.to_test_session_id ?? ""),
  );
}

export function useTestViews(
  { testKey, variantId, kind, tasks, minutes, saved, fallback }: ViewedTest,
  testId: string | undefined,
) {
  const stats = useRef(freshInput());

  const recordInput = () => {
    const test = testOf(testKey);
    const task = test && tasks[test.current];
    const { focus_to_submit_ms, ...taken } = takeInput(stats);
    if (!test || !task || !taken.inputs) return;
    const answers = test.answers[test.current] ?? [];
    queueEvent("answer_input", {
      context: "test",
      task_id: task.taskId,
      test_session_id: test.testId,
      position: test.current + 1,
      fields: fieldCount(task),
      ...valueStats(task, answers),
      ...taken,
    });
  };
  const recordInputOnLeave = useEffectEvent(recordInput);

  const view = (nav: Nav) => {
    const test = testOf(testKey);
    const task = test && tasks[test.current];
    if (!test || !task) return;
    const moved = nav !== "start" && nav !== "resume";
    const prev = moved ? test.visits.at(-2) : undefined;
    queueEvent("test_task_viewed", {
      test_session_id: test.testId,
      variant_kind: kind,
      position: test.current + 1,
      task_id: task.taskId,
      visit_no: test.visits.filter((v) => v.task === test.current).length,
      nav,
      prev_position: prev && prev.task + 1,
      prev_dwell_ms: prev && prev.endedAt - prev.startedAt,
      answered: answeredCount(test),
      elapsed_ms: elapsedMs(test, Date.now()),
    });
  };

  const show = useEffectEvent((id: string) => {
    const test = testOf(testKey);
    if (test?.testId !== id) return;
    const facts = {
      test_session_id: id,
      variant_id: variantId,
      variant_kind: kind,
      tasks: tasks.length,
      minutes,
    };
    const left = leftAt.get(id);
    const [, swapped] = attempt(() => sessionStorage.getItem(swapKey));
    const fresh = swapped === id || test.startedAt >= performance.timeOrigin;
    if (!left && fresh) {
      attempt(() => sessionStorage.removeItem(swapKey));
      const { via = "direct", placement } = (takeIntent() ?? {}) as Entry;
      queueEvent("test_started", { ...facts, via, placement, fallback });
      view("start");
      return;
    }
    queueEvent("test_resumed", {
      ...facts,
      from: !left && test.updatedAt === saved?.updatedAt ? "server" : "local",
      away_ms: Date.now() - (left ?? test.updatedAt),
      answered: answeredCount(test),
    });
    view("resume");
  });

  useEffect(() => {
    if (!testId) return;
    show(testId);
    const path = location.pathname;
    let away = false;
    const leave = (exit: Exit) => {
      const test = testOf(testKey);
      if (away || test?.testId !== testId) return;
      away = true;
      recordInputOnLeave();
      const now = Date.now();
      leftAt.set(testId, now);
      queueEvent(
        "test_left",
        {
          test_session_id: testId,
          position: test.current + 1,
          answered: answeredCount(test),
          elapsed_ms: elapsedMs(test, now),
          over: overtimeAt({ ...test, minutes }, now),
          exit,
          seq: now,
        },
        path,
      );
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") leave("hidden");
      else away = false;
    };
    const onPageHide = () => {
      leave("pagehide");
      flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      removeEventListener("pagehide", onPageHide);
      leave("navigate");
    };
  }, [testId, testKey, minutes]);

  return {
    goTo: (index: number, nav: Nav) => {
      if (index === testOf(testKey)?.current) return;
      recordInput();
      useTestStore.getState().go(testKey, index);
      view(nav);
    },
    recordInput,
    stats,
  };
}
