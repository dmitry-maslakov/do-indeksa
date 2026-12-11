import { maxBy, sumBy } from "es-toolkit";
import { defaultPolicy, type LearningPolicy } from "../policy";
import type { Learning } from "../state";
import type {
  Candidate,
  Decision,
  PlanContext,
  Rule,
  Signal,
} from "./contracts";

interface PlanOptions {
  now: number;
  picked?: Candidate[];
  rules?: Rule[];
  policy?: LearningPolicy;
}

const contributions = (
  candidate: Candidate,
  context: PlanContext,
  signals: Signal[],
) =>
  signals.map(({ name, score }) => ({
    name,
    value: context.policy.signalWeights[name] * score(candidate, context),
  }));

export function plan(
  candidates: Candidate[],
  learning: Learning,
  signals: Signal[],
  size: number,
  { now, picked = [], rules = [], policy = defaultPolicy }: PlanOptions,
): Decision[] {
  if (size <= 0) return [];
  const context = { learning, candidates, picked, policy, now };
  const best = maxBy(
    candidates
      .filter((candidate) => rules.every((r) => r.allows(candidate, context)))
      .map((candidate) => ({
        candidate,
        parts: contributions(candidate, context, signals),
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
      { now, picked: [...picked, best.candidate], rules, policy },
    ),
  ];
}
