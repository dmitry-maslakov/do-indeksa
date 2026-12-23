import { decides, isRight } from "@/db/columns";
import type { LoggedReveal, LoggedSubmit, TaskLog } from "./types";

interface Sitting<S extends LoggedSubmit = LoggedSubmit> {
  submits: S[];
  reveals: LoggedReveal[];
  closed: boolean;
}

const isGraded = ({ outcomes }: LoggedSubmit) =>
  outcomes.some((o) => o === "right" || o === "wrong");

const isFinished = ({ outcomes }: LoggedSubmit) => decides(outcomes);

const shareRight = ({ outcomes }: LoggedSubmit) =>
  outcomes.filter(isRight).length / outcomes.length;

export const isHint = ({ part }: LoggedReveal) => part.startsWith("hint");

export const firstShown = (reveals: LoggedReveal[]) =>
  Math.min(...reveals.filter((r) => !isHint(r)).map((r) => r.at));

function sittingFrom<S extends LoggedSubmit>(
  { submits, reveals, skips }: TaskLog<S>,
  from: number,
  now: number,
  gapMs: number,
) {
  const start = Math.min(
    ...submits.filter((s) => s.at >= from && isGraded(s)).map((s) => s.at),
    ...reveals.filter((r) => r.at >= from && !isHint(r)).map((r) => r.at),
  );
  if (start === Infinity) return;
  const times = [
    ...submits.map((s) => s.at),
    ...reveals.map((r) => r.at),
    ...skips,
  ]
    .filter((at) => at >= start)
    .toSorted((a, b) => a - b);
  const gap = times.findIndex((at, i) => at - (times[i - 1] ?? at) >= gapMs);
  const end = times[gap] ?? Infinity;
  const within = (at: number) => at >= from && at < end;
  return {
    end,
    sitting: {
      submits: submits
        .filter((s) => within(s.at) && isGraded(s))
        .toSorted((a, b) => a.at - b.at),
      reveals: reveals.filter((r) => within(r.at)),
      closed: gap >= 0 || now - (times.at(-1) ?? now) >= gapMs,
    },
  };
}

export function sittings<S extends LoggedSubmit>(
  log: TaskLog<S>,
  now: number,
  gapMs: number,
  from = -Infinity,
): Sitting<S>[] {
  const next = sittingFrom(log, from, now, gapMs);
  if (!next) return [];
  return [next.sitting, ...sittings(log, now, gapMs, next.end)];
}

type Outcome =
  | { at: number; result: "clean" | "helped" }
  | { at: number; result: "fail"; shareRight: number };

export type SittingResult = Outcome | { at: number; result: "studied" };

export function resultOf({
  submits,
  reveals,
  closed,
}: Sitting): SittingResult | undefined {
  const first = submits[0];
  const shownAt = firstShown(reveals);
  if (!first || shownAt < first.at) return { at: shownAt, result: "studied" };

  const right = submits.find((s) => s.correct && s.at < shownAt);
  if (right) {
    const hinted = reveals.some((r) => isHint(r) && r.at < right.at);
    const clean = right === submits.find(isFinished) && !hinted;
    return { at: right.at, result: clean ? "clean" : "helped" };
  }
  const last = submits.findLast((s) => s.at < shownAt) ?? first;
  const shown = shownAt !== Infinity;
  if (!shown && !(closed && submits.some(isFinished))) return;
  return {
    at: shown ? shownAt : last.at,
    result: "fail",
    shareRight: shareRight(last),
  };
}
