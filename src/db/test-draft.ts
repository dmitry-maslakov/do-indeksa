import { sortBy } from "es-toolkit";
import { z } from "zod";
import { maxAnswerLength } from "./columns";

const visit = z.object({
  task: z.number().int().min(0),
  startedAt: z.number().int(),
  endedAt: z.number().int(),
});

export type Visit = z.infer<typeof visit>;

const maxVisits = 500;

function longestVisits(visits: Visit[]) {
  if (visits.length <= maxVisits) return visits;
  const byLength = sortBy(visits, [(v) => v.startedAt - v.endedAt]);
  const kept = new Set(byLength.slice(0, maxVisits));
  return visits.filter((v) => kept.has(v));
}

interface DraftLimits {
  tasks: number;
  parts: number;
}

export const testDraft = ({ tasks, parts }: DraftLimits) =>
  z.object({
    answers: z
      .array(z.array(z.string().max(maxAnswerLength)).max(parts))
      .max(tasks),
    visits: z
      .array(visit.refine((v) => v.task < tasks))
      .transform(longestVisits),
  });

export type TestDraft = z.infer<ReturnType<typeof testDraft>>;
