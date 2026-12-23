"use client";

import { attemptAsync, union } from "es-toolkit";
import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { decides, isRight, type PartOutcome } from "@/db/columns";

import { saveReveal, syncTaskSession } from "@/features/practice/actions";
import { whenFieldReady } from "@/features/practice/answer/input-stats";
import type { Verdict } from "@/features/practice/answer/verdicts";
import { helpOf, openedOf } from "@/features/practice/reveal/help";
import type { RevealPart } from "@/features/practice/reveal/reveals";
import type { SittingState } from "@/features/progress/learning/sitting-state";
import { attemptGapMs } from "@/features/progress/learning/sittings";
import { useExamPath } from "@/i18n/navigation";
import {
  type BrowserEvents,
  type Intent,
  queueEvent,
  takeIntent,
} from "@/lib/analytics-browser";
import { watchAttention } from "@/lib/attention";
import { localTimeZone } from "@/lib/dates";
import { isTransient } from "@/lib/use-error-text";
import { keepAliveMs } from "./session-kind";

type Send = (sessionId?: string) => Promise<string | undefined>;

interface Visit {
  seq: number;
  typed: number;
  verdict?: Verdict;
  verdictShown: boolean;
  revealed: boolean;
  readyMs?: number;
}

interface UnsavedReveal {
  id: string;
  part: RevealPart;
  openedAt: number;
  reported: boolean;
}

type Exit = BrowserEvents["task_left"]["exit"];

interface TaskSession {
  track: (send: Send) => Promise<string | undefined>;
  recorded: () => boolean;
  note: (change: Partial<Omit<Visit, "seq" | "readyMs">>) => void;
  opened: RevealPart[];
  hints: number;
  shown?: "answer" | "solution";
  solution: boolean;
  solved: (string | undefined)[];
  correct: boolean;
  answered: boolean;
  open: (part: RevealPart) => void;
  solve: (outcomes: PartOutcome[], sent: string[]) => void;
  restore: (sitting: SittingState) => void;
  stuck: boolean;
  setStuck: (stuck: boolean) => void;
  round: number;
}

const TaskSessionContext = createContext<TaskSession | null>(null);

function stateOf({ verdict, revealed, typed }: Visit) {
  if (verdict) return verdict === "correct" ? "solved" : verdict;
  if (revealed) return "revealed";
  return typed ? "typing" : "untouched";
}

const inSitting = ({ openedAt }: UnsavedReveal) =>
  Date.now() - openedAt < attemptGapMs;

function failed() {
  queueEvent("request_failed", {
    kind: "practice_action",
    reason: navigator.onLine ? "network" : "offline",
  });
  return undefined;
}

export function TaskSessionProvider({
  taskId,
  children,
}: {
  taskId: string;
  children: ReactNode;
}) {
  const exam = useExamPath();
  const latest = useRef(Promise.resolve<string | undefined>(undefined));
  const sessionId = useRef<string>(undefined);
  const visit = useRef<Visit>({
    seq: 0,
    typed: 0,
    verdictShown: false,
    revealed: false,
  });
  const unsaved = useRef<UnsavedReveal[]>([]);
  const queue = useCallback((send: Send) => {
    latest.current = latest.current.then(async (id) => {
      sessionId.current = (await send(id).catch(failed)) ?? id;
      return sessionId.current;
    });
    return latest.current;
  }, []);
  const saveReveals = useCallback(
    () =>
      queue(async (id) => {
        let session = id;
        unsaved.current = unsaved.current.filter(inSitting);
        for (const reveal of [...unsaved.current]) {
          const [thrownError, result] = await attemptAsync(() =>
            saveReveal({
              id: reveal.id,
              taskId,
              part: reveal.part,
              owner: { sessionId: session },
              exam,
            }),
          );
          if (thrownError && !reveal.reported) {
            failed();
            reveal.reported = true;
          }
          const error = { thrownError, serverError: result?.serverError };
          if (isTransient(error)) break;
          unsaved.current = unsaved.current.filter((kept) => kept !== reveal);
          session = result?.data ?? session;
        }
        return session;
      }),
    [queue, taskId, exam],
  );
  const [opened, setOpened] = useState<RevealPart[]>([]);
  const [solved, setSolved] = useState<(string | undefined)[]>([]);
  const [answered, setAnswered] = useState(false);
  const [stuck, setStuck] = useState(false);
  const [round, setRound] = useState(0);
  const help = helpOf(opened);
  const hasResult = useEffectEvent(
    () =>
      visit.current.verdictShown ||
      Boolean(help.shown) ||
      solved.some((s) => s !== undefined),
  );
  const renew = useEffectEvent((sitting: SittingState) => {
    Object.assign(visit.current, { typed: 0, verdictShown: false });
    setOpened(openedOf(sitting));
    setSolved(sitting.solved);
    setAnswered(false);
    setRound((n) => n + 1);
  });

  useEffect(() => {
    const current = visit.current;
    const path = location.pathname;
    const attention = watchAttention();
    let queued = false;
    const keep = (intent?: Intent) => {
      if (queued || document.visibilityState !== "visible") return;
      queued = true;
      queue(async (id) => {
        queued = false;
        const kept = (
          await syncTaskSession({
            taskId,
            sessionId: id,
            tz: localTimeZone(),
            exam,
            intent,
          })
        )?.data;
        if (kept?.sitting) {
          const waiting = unsaved.current.filter(inSitting);
          const { shown } = helpOf(waiting.map(({ part }) => part));
          if (id) attention.restart();
          Object.assign(current, {
            verdict: undefined,
            revealed: shown !== undefined,
          });
          if (!kept.sitting.current && waiting.length === 0 && hasResult())
            renew(kept.sitting);
        }
        if (kept) saveReveals();
        return kept?.id;
      });
    };
    const leave = (exit: Exit) => {
      current.seq += 1;
      queueEvent(
        "task_left",
        {
          task_id: taskId,
          task_session_id: sessionId.current,
          seq: current.seq,
          exit,
          state: stateOf(current),
          visible_ms: Math.round(attention.read()),
          typed_len: current.typed,
          field_ready_ms: current.readyMs,
        },
        path,
      );
    };
    const toggle = () =>
      document.visibilityState === "visible" ? keep() : leave("hidden");
    const hide = () => leave("pagehide");
    whenFieldReady((ms) => {
      current.readyMs = ms;
    });
    keep(takeIntent());
    const timer = setInterval(keep, keepAliveMs);
    document.addEventListener("visibilitychange", toggle);
    addEventListener("pagehide", hide);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", toggle);
      removeEventListener("pagehide", hide);
      leave("navigate");
      attention.stop();
    };
  }, [taskId, exam, queue, saveReveals]);

  return (
    <TaskSessionContext
      value={{
        track: (send) => {
          saveReveals();
          return queue(send);
        },
        recorded: () => sessionId.current !== undefined,
        note: (change) => Object.assign(visit.current, change),
        opened,
        ...help,
        solved,
        correct:
          solved.length > 0 && solved.every((text) => text !== undefined),
        open: (part) => {
          unsaved.current.push({
            id: crypto.randomUUID(),
            part,
            openedAt: Date.now(),
            reported: false,
          });
          setOpened((all) => [...all, part]);
          saveReveals();
        },
        answered,
        solve: (outcomes, sent) => {
          setSolved(outcomes.map((o, i) => (isRight(o) ? sent[i] : undefined)));
          if (decides(outcomes)) setAnswered(true);
        },
        restore: (sitting) => {
          setOpened((all) => union(openedOf(sitting), all));
          setSolved(sitting.solved);
        },
        stuck,
        setStuck,
        round,
      }}
    >
      {children}
    </TaskSessionContext>
  );
}

export function useTaskSession() {
  const value = use(TaskSessionContext);
  if (!value) throw new Error("useTaskSession needs a TaskSessionProvider");
  return value;
}
