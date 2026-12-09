import { describe, expect, it } from "vitest";
import { costsOf } from "./penalty";

describe("costsOf", () => {
  it("takes a share of the task's points for a wrong answer", () => {
    const penalty = { wrong: { share: 0.16 }, blank: 0.5 };
    expect([3, 4, 5, 6, 7].map((p) => costsOf(penalty, p).wrong)).toEqual([
      0.48, 0.64, 0.8, 0.96, 1.12,
    ]);
    expect(costsOf(penalty, 3).blank).toBe(0.5);
  });

  it("takes the same points for every task", () => {
    const penalty = { wrong: { points: 0.5 }, blank: 1 };
    expect(costsOf(penalty, 5)).toEqual({ wrong: 0.5, blank: 1 });
  });
});
