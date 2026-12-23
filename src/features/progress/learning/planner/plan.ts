import { maxBy, sumBy } from "es-toolkit";
import type { Learning } from "../state";
import type { Candidate, Decision, Rule, Signal } from "./contracts";

interface PlanOptions {
  now: number;
  picked?: Candidate[];
  rules?: Rule[];
}

export function plan(
  candidates: Candidate[],
  learning: Learning,
  signals: Signal[],
  size: number,
  { now, picked = [], rules = [] }: PlanOptions,
): Decision[] {
  if (size <= 0) return [];
  const context = { learning, candidates, picked, now };
  const best = maxBy(
    candidates
      .filter((candidate) => rules.every((r) => r.allows(candidate, context)))
      .map((candidate) => ({
        candidate,
        parts: signals.map(({ name, score }) => ({
          name,
          value: score(candidate, context),
        })),
      })),
    ({ parts }) => sumBy(parts, (p) => p.value),
  );
  const strongest = best && maxBy(best.parts, (p) => p.value);
  if (!best || !strongest) return [];
  return [
    { candidate: best.candidate, reason: strongest.name },
    ...plan(
      candidates.filter((c) => c !== best.candidate),
      learning,
      signals,
      size - 1,
      { now, picked: [...picked, best.candidate], rules },
    ),
  ];
}
