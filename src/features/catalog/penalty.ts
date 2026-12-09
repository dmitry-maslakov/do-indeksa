import { round } from "es-toolkit";

export interface Penalty {
  wrong: { share: number } | { points: number };
  blank: number;
}

export type PointsUnit = "test" | "admission";

const fractionNoun = 2;

export const nounCount = (points: number) =>
  Number.isInteger(points) ? points : fractionNoun;

export const amountOf = (points: number, unit: PointsUnit) => ({
  points,
  noun: nounCount(points),
  unit,
});

export const penaltyFacts = (
  { wrong, blank }: Penalty,
  amount: (points: number) => string,
) => ({
  ...("share" in wrong
    ? { by: "share", share: wrong.share, points: "" }
    : { by: "points", share: 0, points: amount(wrong.points) }),
  blank: amount(blank),
});

export interface Costs {
  wrong: number;
  blank: number;
}

export const costDigits = 2;

export const costsOf = ({ wrong, blank }: Penalty, points: number): Costs => ({
  wrong:
    "share" in wrong ? round(points * wrong.share, costDigits) : wrong.points,
  blank,
});
