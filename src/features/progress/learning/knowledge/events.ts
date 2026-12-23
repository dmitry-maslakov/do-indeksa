import { sortBy } from "es-toolkit";
import { decides, type PartOutcome } from "@/db/columns";
import { dateIn } from "@/lib/dates";
import { isHint } from "../sittings";
import type { TaskLog } from "../types";

type Step =
  | { kind: "open"; test: boolean }
  | { kind: "hint"; n: number }
  | { kind: "reveal" }
  | { kind: "submit"; outcomes: PartOutcome[]; correct: boolean }
  | { kind: "skip" };

export type LearningEvent = Step & { taskId: string; at: number; day: string };

const answered = (outcomes: PartOutcome[]) =>
  decides(outcomes) || outcomes.includes("dontKnow");

function eventsOfLog(log: TaskLog, gapMs: number): LearningEvent[] {
  const steps = [
    ...log.submits
      .filter((s) => answered(s.outcomes))
      .map(({ at, kind, outcomes, correct }) => ({
        at,
        test: kind === "mock",
        step: { kind: "submit", outcomes, correct } as const,
      })),
    ...log.reveals.map((reveal) => ({
      at: reveal.at,
      test: reveal.kind === "mock",
      step: isHint(reveal)
        ? ({ kind: "hint", n: Number(reveal.part.slice(-1)) } as const)
        : ({ kind: "reveal" } as const),
    })),
    ...log.skips.map((at) => ({
      at,
      test: false,
      step: { kind: "skip" } as const,
    })),
  ].toSorted((a, b) => a.at - b.at);
  let inTest = false;
  return steps.flatMap(({ at, test, step }, i) => {
    const before = steps[i - 1];
    const testBegins = step.kind === "submit" && test && !inTest;
    const opens = !before || at - before.at >= gapMs || testBegins;
    inTest = test && (opens || inTest);
    const base = { taskId: log.taskId, at, day: dateIn(at, log.tz) };
    const event = { ...step, ...base };
    return opens ? [{ kind: "open", test, ...base }, event] : [event];
  });
}

export const eventsOf = (logs: TaskLog[], gapMs: number) =>
  sortBy(
    logs.flatMap((log) => eventsOfLog(log, gapMs)),
    ["at", "taskId"],
  );
