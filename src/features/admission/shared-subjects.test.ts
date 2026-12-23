import { describe, expect, it } from "vitest";
import { sharedSubjects } from "./shared-subjects";

describe("sharedSubjects", () => {
  const year = (n: number, subjects: string[]) => ({ years: [n], subjects });
  const text = { years: [3, 4], text: "Opis." };

  it.each([
    [
      "two years on both sides",
      [year(1, ["A", "B"]), year(2, ["C"]), text],
      [{ years: [1, 2], subjects: ["A", "C", "D"] }, text],
      { years: 2, shared: 2, total: 3 },
    ],
    [
      "the first year when the other lists only that",
      [year(1, ["A", "B"]), year(2, ["C"]), text],
      [year(1, ["B"]), { years: [2, 3, 4], text: "Opis." }],
      { years: 1, shared: 1, total: 2 },
    ],
    [
      "nothing when a list spans the third year",
      [year(1, ["A"]), year(2, ["B"]), text],
      [
        { years: [1, 2, 3], subjects: ["A"] },
        { years: [4], text: "Opis." },
      ],
      { years: 0, shared: 0, total: 0 },
    ],
    [
      "nothing before the first list",
      [year(1, ["A"]), year(2, ["B"])],
      [{ years: [1], text: "Opis." }, year(2, ["B"])],
      { years: 0, shared: 0, total: 0 },
    ],
    [
      "no shared names",
      [year(1, ["A"]), year(2, ["B"])],
      [year(1, ["C"]), year(2, ["D"])],
      { years: 2, shared: 0, total: 2 },
    ],
  ])("compares %s", (_, own, other, expected) => {
    expect(sharedSubjects(own, other)).toEqual(expected);
  });
});
