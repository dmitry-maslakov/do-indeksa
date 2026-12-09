import { round } from "es-toolkit";

export interface Penalty {
  wrong: { share: number } | { points: number };
  blank: number;
}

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
