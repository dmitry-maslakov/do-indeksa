import { z } from "zod";

export const partOutcomes = [
  "right",
  "wrong",
  "empty",
  "unreadable",
  "dontKnow",
] as const;

export type PartOutcome = (typeof partOutcomes)[number];

export const isRight = (outcome: PartOutcome) => outcome === "right";

export const storedReveals = [
  "hint1",
  "hint2",
  "hint3",
  "answer",
  "solution",
] as const;

export type StoredReveal = (typeof storedReveals)[number];

export const sessionKinds = ["first", "retry", "mock"] as const;

export type SessionKind = (typeof sessionKinds)[number];

export const isPractice = ({ kind }: { kind: SessionKind }) => kind !== "mock";

export const suggestionReasons = [
  "first",
  "stuck",
  "change",
  "next",
  "almost",
  "started",
  "done",
  "review",
] as const;

export type SuggestionReason = (typeof suggestionReasons)[number];

export const reportKinds = [
  "statement",
  "answer",
  "solution",
  "other",
] as const;

const visit = z.object({
  id: z.uuid(),
  task: z.number().int().min(0),
  startedAt: z.number().int(),
  endedAt: z.number().int(),
});

interface DraftLimits {
  tasks: number;
  parts: number;
}

export const testDraft = ({ tasks, parts }: DraftLimits) =>
  z.object({
    answers: z.array(z.array(z.string().max(500)).max(parts)).max(tasks),
    visits: z.array(visit.refine((v) => v.task < tasks)).max(500),
  });

export type Visit = z.infer<typeof visit>;
export type TestDraft = z.infer<ReturnType<typeof testDraft>>;
