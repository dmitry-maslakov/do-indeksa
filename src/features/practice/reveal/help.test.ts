import { describe, expect, it } from "vitest";
import { openSitting } from "@/features/progress/learning/sitting-state";
import { blocksOf, cardsOf, helpOf, offered, openedOf } from "./help";

describe("openedOf", () => {
  it("opens the hints, then the result, then the solution", () => {
    expect(openedOf(openSitting)).toEqual([]);
    expect(openedOf({ ...openSitting, hints: 2 })).toEqual([0, 1]);
    expect(
      openedOf({ ...openSitting, hints: 1, answer: true, solution: true }),
    ).toEqual([0, "answer", "solution"]);
  });
});

describe("helpOf", () => {
  it("counts hints and finds what shows the answer", () => {
    expect(helpOf([])).toEqual({
      hints: 0,
      shown: undefined,
      solution: false,
    });
    expect(helpOf([0, 1, "answer", "solution"])).toEqual({
      hints: 2,
      shown: "answer",
      solution: true,
    });
    expect(helpOf([0, "solution", "answer"]).shown).toBe("solution");
  });
});

describe("offered", () => {
  const ladder = { opened: [], hintCount: 2, correct: false };

  it("offers the next hint, the answer and the solution first", () => {
    expect(offered(ladder)).toEqual([0, "answer", "solution"]);
    expect(offered({ ...ladder, opened: [0] })).toEqual([
      1,
      "answer",
      "solution",
    ]);
  });

  it("stops offering hints once they are all open or there are none", () => {
    expect(offered({ ...ladder, opened: [0, 1] })).toEqual([
      "answer",
      "solution",
    ]);
    expect(offered({ ...ladder, hintCount: 0 })).toEqual([
      "answer",
      "solution",
    ]);
  });

  it("leaves only the solution after the answer is shown or solved", () => {
    expect(offered({ ...ladder, opened: [0, "answer"] })).toEqual(["solution"]);
    expect(offered({ ...ladder, correct: true })).toEqual(["solution"]);
    expect(offered({ ...ladder, opened: [0], correct: true })).toEqual([
      "solution",
    ]);
  });

  it("offers nothing once the solution is open", () => {
    expect(offered({ ...ladder, opened: ["solution"] })).toEqual([]);
    expect(offered({ ...ladder, opened: ["solution"], correct: true })).toEqual(
      [],
    );
  });
});

describe("cardsOf", () => {
  it("keeps the answer card next to the hints", () => {
    expect(cardsOf([0, "answer"])).toEqual([0, "answer"]);
  });

  it("drops the answer card next to an open solution", () => {
    expect(cardsOf(["answer", "solution"])).toEqual(["solution"]);
  });
});

describe("blocksOf", () => {
  it("lists the hints, the answer and the solution in ladder order", () => {
    const help = { hints: ["h1", "h2"], answer: "a", solution: "s" };
    expect(blocksOf(help)).toEqual([
      { part: 0, html: "h1" },
      { part: 1, html: "h2" },
      { part: "answer", html: "a" },
      { part: "solution", html: "s" },
    ]);
  });
});
