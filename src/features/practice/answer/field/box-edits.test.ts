import { describe, expect, it } from "vitest";
import {
  type BoxKind,
  type Layout,
  layoutOf,
  sentOf,
} from "@/features/catalog/answer/boxes";
import {
  blankLayout,
  grown,
  pastedComma,
  pastedLayout,
  shrunk,
  splitAtComma,
  withBox,
  withBracket,
} from "./box-edits";

describe("editing the boxes", () => {
  const sentAfter = (layout: Layout | null) => layout && sentOf(layout);

  it("gives a sequence a fixed box for each item", () => {
    expect(blankLayout("sequence", 3)).toEqual({
      kind: "sequence",
      boxes: ["", "", ""],
    });
    const layout = layoutOf("sequence", "1;2");
    expect(layout && sentOf(grown(layout, 2))).toBe("1;2");
    expect(layout && sentOf(shrunk(layout, 0))).toBe("1;2");
  });

  it("sends nothing while every box is empty", () => {
    for (const kind of [
      "values",
      "point",
      "points",
      "sequence",
      "interval",
    ] as const)
      expect(sentOf(blankLayout(kind, 2))).toBe("");
  });

  it("changes one box by its place", () => {
    const layout = layoutOf("interval", "(0;1)\\cup\\{2\\}");
    const next = layout && withBox(layout, 2, "5");
    expect(next && sentOf(next)).toBe("(0;1)\\cup\\{5\\}");
  });

  it("adds a box, a row, a piece or an isolated point", () => {
    const values = layoutOf("values", "1;2");
    expect(sentAfter(values && withBox(grown(values, 0), 2, "3"))).toBe(
      "1;2;3",
    );
    const points = layoutOf("points", "(1;2)");
    expect(sentAfter(points && withBox(grown(points, 2), 2, "3"))).toBe(
      "(1;2);(3;)",
    );
    const interval = layoutOf("interval", "(0;1)");
    expect(sentAfter(interval && withBox(grown(interval, 0), 2, "3"))).toBe(
      "(0;1)\\cup(3;)",
    );
    expect(
      sentAfter(interval && withBox(grown(interval, 0, true), 2, "3")),
    ).toBe("(0;1)\\cup\\{3\\}");
  });

  it("removes a box but keeps the last one", () => {
    const values = layoutOf("values", "1;2");
    expect(sentAfter(values && shrunk(values, 0))).toBe("2");
    const one = layoutOf("values", "1");
    expect(sentAfter(one && shrunk(one, 0))).toBe("1");
  });

  it("sets the brackets of a piece and keeps an infinite end round", () => {
    const interval = layoutOf("interval", "(-\\infty;1)");
    expect(sentAfter(interval && withBracket(interval, 0, "["))).toBe(
      "(-\\infty;1)",
    );
    expect(sentAfter(interval && withBracket(interval, 0, "]"))).toBe(
      "(-\\infty;1]",
    );
    const finite = layoutOf("interval", "(0;1)");
    expect(sentAfter(finite && withBracket(finite, 0, "["))).toBe("[0;1)");
  });

  it("rounds a bracket when its end becomes infinite", () => {
    const interval = layoutOf("interval", "[0;1]");
    expect(sentAfter(interval && withBox(interval, 0, "-\\infty"))).toBe(
      "(-\\infty;1]",
    );
    expect(sentAfter(interval && withBox(interval, 1, "\\infty"))).toBe(
      "[0;\\infty)",
    );
  });
});

describe("splitAtComma", () => {
  const split = (kind: BoxKind, text: string, flat = 0) => {
    const layout = layoutOf(kind, text);
    return layout && sentOf(splitAtComma(layout, flat));
  };

  it("lays the decimal comma of an interval typed in one go into two ends", () => {
    expect(split("interval", "(0{,}1;)")).toBe("(0;1)");
    expect(split("interval", "[-1{,}\\frac{1}{2};)")).toBe("[-1;\\frac{1}{2})");
    expect(split("interval", "(0;1)\\cup(2{,}3;)", 2)).toBe("(0;1)\\cup(2;3)");
  });

  it("splits a coordinate list typed in one go over the empty boxes", () => {
    expect(split("point", "(1{,}2{,}3;;)")).toBe("(1;2;3)");
    expect(split("point", "(1{,}2{,}3;)")).toBe("(1{,}2{,}3;)");
  });

  it("splits the decimal of an earlier box of the row", () => {
    expect(split("point", "(0{,}1;-1;)", 1)).toBe("(0;1;-1)");
    expect(split("point", "(0{,}1;\\frac{(1+2)}{3};)", 1)).toBe(
      "(0;1;\\frac{(1+2)}{3})",
    );
    expect(split("points", "(5;6;7);(0{,}1;-1;)", 4)).toBe("(5;6;7);(0;1;-1)");
    expect(split("point", "(0{,}5;1{,}2;)", 1)).toBe("(0{,}5;1;2)");
    expect(split("point", "(0{,}5;1;2)", 2)).toBe("(0{,}5;1;2)");
  });

  it("splits a decimal at the end of a fraction, a root or a power", () => {
    expect(split("interval", "(\\frac{1+\\sqrt5}{2{,}3};)")).toBe(
      "(\\frac{1+\\sqrt5}{2};3)",
    );
    expect(split("interval", "(\\frac{1}{\\sqrt{2{,}3}};)")).toBe(
      "(\\frac{1}{\\sqrt{2}};3)",
    );
    expect(split("point", "(2^{3{,}4{,}5};;)")).toBe("(2^{3};4;5)");
    expect(split("interval", "(1;\\frac{1}{2{,}5})", 1)).toBe(
      "(1;\\frac{1}{2{,}5})",
    );
  });

  it("keeps a decimal that has nothing to be split from", () => {
    expect(split("interval", "(0{,}5;1)")).toBe("(0{,}5;1)");
    expect(split("interval", "(0{,}5;)")).toBe("(0;5)");
    expect(split("interval", "(1;2{,}5)", 1)).toBe("(1;2{,}5)");
    expect(split("interval", "(\\frac{1{,}5}{2};)")).toBe(
      "(\\frac{1{,}5}{2};)",
    );
    expect(split("interval", "(1{,};)")).toBe("(1{,};)");
  });
});

describe("pastedLayout", () => {
  it.each([
    ["interval", "[0,2]", "[0;2]"],
    ["interval", "x\\in[0,2]", "[0;2]"],
    [
      "interval",
      "(-∞,-1)∪(0,1)∪(1,+∞)",
      "(-\\infty;-1)\\cup(0;1)\\cup(1;+\\infty)",
    ],
    ["point", "(3,2)", "(3;2)"],
    ["point", "(1,4)", "(1;4)"],
    ["points", "(1,2),(3,4)", "(1;2);(3;4)"],
    ["values", "1, 4", "1;4"],
    ["values", "1;4", "1;4"],
    ["values", "x = 0,25, -1,5", "0{,}25;-1{,}5"],
  ] as const)("lays %s %s out in boxes", (kind, text, sent) => {
    const layout = pastedLayout(kind, text, 2);
    expect(layout && sentOf(layout)).toBe(sent);
  });

  it.each([
    ["values", "1,4"],
    ["values", "-1,5"],
    ["interval", "5"],
    ["interval", "\\emptyset"],
    ["point", "(1,2,3)"],
    ["point", "7"],
  ] as const)("leaves %s %s to the field", (kind, text) => {
    expect(pastedLayout(kind, text, 2)).toBeNull();
  });
});

describe("pastedComma", () => {
  it("reads a comma between digits as the decimal comma of the field", () => {
    expect(pastedComma("1,4")).toBe("1{,}4");
    expect(pastedComma("-1,5")).toBe("-1{,}5");
    expect(pastedComma("0,25")).toBe("0{,}25");
    expect(pastedComma("\\frac{1,5}{2}")).toBe("\\frac{1{,}5}{2}");
  });

  it("leaves a comma with a space or next to a letter as it is", () => {
    expect(pastedComma("1, 4")).toBe("1, 4");
    expect(pastedComma("2\\pi,3")).toBe("2\\pi,3");
    expect(pastedComma("x,1")).toBe("x,1");
  });
});
