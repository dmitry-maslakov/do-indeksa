import { attemptAsync } from "es-toolkit";
import { useLocale, useTranslations } from "next-intl";
import { isNavigationError } from "next-safe-action";
import { useAction } from "next-safe-action/hooks";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { fieldCount } from "@/features/catalog/answer/choice";
import { discardTest, saveTest, submitTest } from "@/features/tests/actions";
import { reviewHref } from "@/features/tests/review";
import { answeredCount, isLeft } from "@/features/tests/state";
import type { UnfinishedTest } from "@/features/tests/test-sessions";
import type { VariantTask } from "@/features/variants/variants";
import { useRouter } from "@/i18n/navigation";
import { queueEvent } from "@/lib/analytics-browser";
import { localTimeZone, secondMs } from "@/lib/dates";
import {
  type ActionError,
  isOutdated,
  isTransient,
  useErrorText,
} from "@/lib/use-error-text";
import {
  inOrder,
  isSameEdit,
  type LocalTest,
  testKey,
  useTestHydrated,
  useTestStore,
  visitsAt,
} from "./test-store";

const { open, resume, seen, accept, merge, renew, clear } =
  useTestStore.getState();

const draftSaveMs = 1.5 * secondMs;
const draftRepeatMs = 10 * secondMs;

const maxSends = 3;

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

export function useTestDraft(
  exam: string,
  variantId: string,
  tasks: VariantTask[],
  saved: UnfinishedTest | undefined,
) {
  const key = testKey(exam, variantId);
  const hydrated = useTestHydrated();
  const kept = useTestStore((s) => s.tests[key]);
  const taskIds = tasks.map((task) => task.taskId);
  const test = kept && inOrder(kept, taskIds);
  const placed = test === kept;
  const fields = { taskIds, parts: tasks.map(fieldCount) };
  const t = useTranslations("Exam");
  const errors = useTranslations("Errors");
  const locale = useLocale();
  const errorText = useErrorText();
  const router = useRouter();
  const [leftId, setLeftId] = useState<string>();
  const left = test?.testId === leftId ? test : undefined;
  const [waiting, setWaiting] = useState(false);
  const opened = useRef<UnfinishedTest>(undefined);
  const mounted = useRef(false);
  const finishing = useRef<string>(undefined);
  const saves = useRef(Promise.resolve());
  const failure = useRef<{ sent: LocalTest; error: ActionError }>(undefined);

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
  const { executeAsync: submit, isPending } = useAction(submitTest, {
    onError: ({ error }) => onFinishFailed(error),
  });
  const { execute: discard } = useAction(discardTest, {
    onError: ({ error }) => failed("test_discard", error),
  });

  const stored = () => useTestStore.getState().tests[key];
  const payload = (sent: LocalTest) => ({
    id: sent.testId,
    variantId,
    startedAt: sent.startedAt,
    draft: { answers: sent.answers, visits: visitsAt(sent, Date.now()) },
    revision: sent.revision,
    taskIds: sent.taskIds,
    exam,
  });

  const settle = useEffectEvent(() => {
    const latest = stored();
    if (latest && !isLeft(latest, Date.now())) return true;
    if (latest && answeredCount(latest) > 0) setLeftId(latest.testId);
    else open(key, fields);
    return false;
  });
  const show = useEffectEvent((server: UnfinishedTest | undefined) => {
    open(key, fields, server, server !== opened.current);
    opened.current = server;
    settle();
  });
  useEffect(() => {
    if (hydrated || !placed) show(saved);
  }, [hydrated, placed, saved]);
  useEffect(() => {
    mounted.current = true;
    finishing.current = undefined;
    return () => {
      mounted.current = false;
    };
  }, []);

  const save = useEffectEvent(async () => {
    for (let sends = 0; sends < maxSends; sends++) {
      const sent = stored();
      if (!sent?.unsaved || finishing.current === sent.testId || !settle())
        return;
      const last = failure.current;
      const isRepeat = last !== undefined && isSameEdit(last.sent, sent);
      if (isRepeat && !isTransient(last.error)) return;
      const [thrownError, result] = await attemptAsync(() =>
        saveTest(payload(sent)),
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
  const back = useEffectEvent(() => {
    if (document.visibilityState === "visible" && !finishing.current) settle();
  });
  useEffect(() => {
    if (!hydrated || left) return;
    const leave = () => {
      seen(key);
      queueSave();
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

  return {
    testKey: key,
    test,
    left,
    pending: isPending || waiting,
    finish: async () => {
      finishing.current = test?.testId;
      setWaiting(true);
      await saves.current;
      setWaiting(false);
      for (let sends = 0; sends < maxSends; sends++) {
        const sent = stored();
        finishing.current = sent?.testId;
        if (!sent) return;
        const [error, result] = await attemptAsync(() =>
          submit({ ...payload(sent), tz: localTimeZone(), locale }),
        );
        if (isNavigationError(error)) clear(key, sent);
        const data = result?.data;
        if (!data) return;
        if (data.state === "stale") merge(key, sent, data.test);
        else renew(key, sent.testId);
      }
      onFinishFailed();
    },
    resume: () => {
      resume(key);
      setLeftId(undefined);
    },
    restart: (from: LocalTest) => {
      discard({ id: from.testId });
      clear(key, from);
      open(key, fields);
      setLeftId(undefined);
    },
  };
}
