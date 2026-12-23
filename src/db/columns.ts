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

export const reportKinds = [
  "statement",
  "answer",
  "solution",
  "other",
] as const;

export interface Penalty {
  wrong: { share: number } | { points: number };
  blank: number;
}

export interface TestRules {
  weekly: boolean;
  penalty?: Penalty;
  places: Record<string, { points: number; minutes: number }>;
}
