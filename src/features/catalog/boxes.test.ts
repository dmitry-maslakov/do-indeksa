import { describe, expect, it } from "vitest";
import {
  arityOf,
  type BoxKind,
  boxesOf,
  decimalComma,
  layoutOf,
  sentForm,
  sentOf,
} from "./boxes";

const sent = (kind: BoxKind, expected: string) => sentForm({ expected, kind });

describe("sentForm", () => {
  it.each([
    ["values", "4, \\sqrt{2}", "4;\\sqrt{2}"],
    ["values", "\\frac{1}{2}, 0.25", "\\frac{1}{2};0{,}25"],
    ["values", "\\{-4,5\\}", "-4;5"],
    ["values", "\\emptyset", "\\emptyset"],
    ["point", "(0,1,2)", "(0;1;2)"],
    [
      "point",
      "(\\frac{3}{2}(9-\\sqrt{65}),-6)",
      "(\\frac{3}{2}(9-\\sqrt{65});-6)",
    ],
    ["points", "(2,\\frac{1}{2}), (1,1)", "(2;\\frac{1}{2});(1;1)"],
    ["sequence", "24, 10", "24;10"],
    ["sequence", "\\log_5 8, 1.5, \\log_2 3", "\\log_5 8;1{,}5;\\log_2 3"],
    [
      "interval",
      "(-\\infty,0)\\cup(2,+\\infty)",
      "(-\\infty;0)\\cup(2;+\\infty)",
    ],
    ["interval", "[-1,3]", "[-1;3]"],
    [
      "interval",
      "\\left[\\frac{\\pi}{6},\\frac{\\pi}{2}\\right]",
      "[\\frac{\\pi}{6};\\frac{\\pi}{2}]",
    ],
    ["interval", "(-\\infty,0)\\cup\\{1\\}", "(-\\infty;0)\\cup\\{1\\}"],
    ["interval", "\\{-4,5\\}", "\\{-4\\}\\cup\\{5\\}"],
    ["interval", "\\emptyset", "\\emptyset"],
  ] as const)("sends %s %s as %s", (kind, expected, text) => {
    expect(sent(kind, expected)).toBe(text);
  });

  it("keeps a value as it is, with the decimal comma", () => {
    expect(sentForm({ expected: "19.1" })).toBe("19{,}1");
    expect(sentForm({ expected: "(a,b)" })).toBe("(a,b)");
  });
});

describe("layoutOf and sentOf", () => {
  it.each([
    ["values", "1{,}5;2"],
    ["values", "1{,}4"],
    ["values", "1;"],
    ["point", "(3;2)"],
    ["point", "(\\frac{1}{2};\\sqrt{2};-1)"],
    ["point", "(1{,}5;2)"],
    ["points", "(1;2);(3;4)"],
    ["sequence", "3;1{,}5;2"],
    ["interval", "(-\\infty;-1)\\cup(0;1]"],
    ["interval", "[0;2)\\cup\\{3\\}"],
    ["interval", "(0{,}5;1)\\cup\\{1{,}4\\}"],
    ["interval", "(;)\\cup(0;1)"],
    ["values", "\\emptyset"],
    ["interval", "\\emptyset"],
  ] as const)("returns the sent text of %s %s", (kind, text) => {
    const layout = layoutOf(kind, text);
    expect(layout && sentOf(layout)).toBe(text);
  });

  it("reads boxes in order", () => {
    const layout = layoutOf("interval", "(-\\infty;-1)\\cup\\{0\\}\\cup[2;3)");
    expect(layout && boxesOf(layout)).toEqual([
      "-\\infty",
      "-1",
      "0",
      "2",
      "3",
    ]);
  });

  it("reads the boxes of the old style", () => {
    expect(layoutOf("values", "x\\in\\{1,\\ \\sqrt{2}\\}")).toEqual({
      kind: "values",
      boxes: ["1", "\\sqrt{2}"],
    });
    expect(
      layoutOf(
        "values",
        "\\theta\\in\\left\\{\\frac{\\pi}{6},\\frac{5\\pi}{6}\\right\\}",
      ),
    ).toEqual({
      kind: "values",
      boxes: ["\\frac{\\pi}{6}", "\\frac{5\\pi}{6}"],
    });
    expect(layoutOf("values", "\\alpha_1=-2;2")).toEqual({
      kind: "values",
      boxes: ["-2", "2"],
    });
    expect(layoutOf("point", "T=\\left(0,1,2\\right)")).toEqual({
      kind: "point",
      boxes: ["0", "1", "2"],
    });
    expect(layoutOf("interval", "\\left(1,2\\right\\rbrack")).toEqual({
      kind: "interval",
      pieces: [{ open: "(", from: "1", to: "2", close: "]" }],
    });
  });

  it.each([
    ["\\pm2", ["2", "-2"]],
    ["\\pm1+\\sqrt2;3", ["1+\\sqrt2", "-1+\\sqrt2", "3"]],
    [
      "\\frac{1\\pm\\sqrt5}{2}",
      ["\\frac{1+\\sqrt5}{2}", "\\frac{1-\\sqrt5}{2}"],
    ],
    ["1\\pm a\\mp b", ["1+a-b", "1-a+b"]],
  ])("reads ± in %s as two values", (text, boxes) => {
    expect(layoutOf("values", text)).toEqual({ kind: "values", boxes });
  });

  it("splits a lone decimal of an old tuple or interval, which cannot be one number", () => {
    expect(layoutOf("point", "(1{,}2)")).toEqual({
      kind: "point",
      boxes: ["1", "2"],
    });
    expect(layoutOf("points", "(1{,}2);(\\frac{1{,}5}{2}{,}3)")).toEqual({
      kind: "points",
      rows: [
        ["1", "2"],
        ["\\frac{1{,}5}{2}", "3"],
      ],
    });
    expect(layoutOf("interval", "\\left\\lbrack0{,}2\\right\\rbrack")).toEqual({
      kind: "interval",
      pieces: [{ open: "[", from: "0", to: "2", close: "]" }],
    });
  });

  it("does not read what has no boxes", () => {
    expect(layoutOf("interval", "(1;2;3)")).toBeNull();
    expect(layoutOf("point", "\\emptyset")).toBeNull();
    expect(layoutOf("sequence", "\\emptyset")).toBeNull();
  });
});

describe("arityOf", () => {
  it.each([
    [{ expected: "(1,2,3)", kind: "point" as const }, 3],
    [{ expected: "(1,2)", kind: "point" as const, var: "(x,y,z)" }, 3],
    [{ expected: "(1,2),(3,4)", kind: "points" as const }, 2],
    [{ expected: "(1,2)", kind: "point" as const, var: "T" }, 2],
    [{ expected: "24, 10", kind: "sequence" as const }, 2],
  ])("counts the boxes of %j", (part, size) => {
    expect(arityOf(part)).toBe(size);
  });
});

describe("decimalComma", () => {
  it("writes the decimal point of the key as the comma the field uses", () => {
    expect(decimalComma("19.1")).toBe("19{,}1");
    expect(decimalComma("x=0.3010275")).toBe("x=0{,}3010275");
    expect(decimalComma("1.5+2.25")).toBe("1{,}5+2{,}25");
  });

  it("leaves everything else as it is", () => {
    expect(decimalComma("\\frac{60}{13}")).toBe("\\frac{60}{13}");
    expect(decimalComma("19{,}1")).toBe("19{,}1");
    expect(decimalComma("x.")).toBe("x.");
  });
});
