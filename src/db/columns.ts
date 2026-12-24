export const noId = "00000000-0000-0000-0000-000000000000";

export const testKinds = [
  "official",
  "curated",
  "random",
  "custom",
  "weekly",
] as const;

export const partOutcomes = [
  "right",
  "wrong",
  "empty",
  "unreadable",
  "dontKnow",
] as const;

export type PartOutcome = (typeof partOutcomes)[number];

export const isRight = (outcome: PartOutcome) => outcome === "right";

export const decides = (outcomes: PartOutcome[]) =>
  outcomes.every(isRight) || outcomes.includes("wrong");

export const hintParts = ["hint1", "hint2", "hint3"] as const;

export const shownParts = ["answer", "solution"] as const;

export const storedReveals = [...hintParts, ...shownParts] as const;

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

export const reportKinds = [
  "statement",
  "answer",
  "solution",
  "other",
] as const;

export const maxAnswerLength = 500;

export const maxReportLength = 1000;

export interface Penalty {
  wrong: { share: number } | { points: number };
  blank: number;
}

export interface TestRules {
  weekly: boolean;
  penalty?: Penalty;
  places: Record<string, { points: number; minutes: number }>;
}
