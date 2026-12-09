import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import messages from "../../../messages/sr-Latn.json";
import { amountOf, costsOf, penaltyFacts } from "./penalty";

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

describe("amountOf", () => {
  const t = createTranslator({
    locale: "sr-Latn",
    messages,
    namespace: "Points",
  });

  it.each([
    [0.5, "admission", "0,5 boda"],
    [1, "admission", "1 bod"],
    [1.5, "admission", "1,5 boda"],
    [2, "admission", "2 boda"],
    [5, "admission", "5 bodova"],
    [0.5, "test", "0,5 poena"],
    [1, "test", "1 poen"],
  ] as const)("counts %d of %s", (points, unit, text) => {
    expect(t("amount", amountOf(points, unit))).toBe(text);
  });
});

describe("penaltyFacts", () => {
  const t = createTranslator({
    locale: "sr-Latn",
    messages,
    namespace: "ExamAbout",
  });

  it.each([
    [{ share: 0.16 }, /oduzima 16% bodova zadatka, zadatak bez odgovora <1>,/],
    [{ points: 2 }, /oduzima <2>, zadatak bez odgovora <1>,/],
  ])("states a penalty of %j", (wrong, rule) => {
    const facts = penaltyFacts({ wrong, blank: 1 }, (x) => `<${x}>`);
    expect(t("penalty", { ...facts, unit: "bodova" })).toMatch(rule);
  });
});
