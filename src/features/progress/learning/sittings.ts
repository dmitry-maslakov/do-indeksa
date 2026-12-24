import { decides, isRight } from "@/db/columns";
import { hourMs } from "@/lib/dates";
import type { LoggedReveal, LoggedSubmit, TaskLog } from "./types";

export const sittingGapMs = hourMs;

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

export function sittings<S extends LoggedSubmit>(
  { submits, reveals, skips }: TaskLog<S>,
  now: number,
): Sitting<S>[] {
  const times = [
    ...submits.map((s) => s.at),
    ...reveals.map((r) => r.at),
    ...skips,
  ].toSorted((a, b) => a - b);
  const starts = times.filter(
    (at, i) => at - (times[i - 1] ?? -Infinity) >= sittingGapMs,
  );
  const silent = now - (times.at(-1) ?? now) >= sittingGapMs;
  return starts
    .map((start, i) => {
      const end = starts[i + 1] ?? Infinity;
      const within = ({ at }: { at: number }) => at >= start && at < end;
      return {
        submits: submits
          .filter((s) => within(s) && isGraded(s))
          .toSorted((a, b) => a.at - b.at),
        reveals: reveals.filter(within),
        closed: end !== Infinity || silent,
      };
    })
    .filter((s) => s.submits.length > 0 || firstShown(s.reveals) !== Infinity);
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
