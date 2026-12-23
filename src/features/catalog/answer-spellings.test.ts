import { allTasks } from "content-collections";
import { compact, uniq } from "es-toolkit";
import { describe, expect, it } from "vitest";
import {
  decimalComma,
  isBoxKind,
  isInfiniteEnd,
  isRange,
  type Layout,
  layoutOf,
  sentOf,
} from "./boxes";
import { type GradedPart, gradeParts } from "./checker";
import { kindOf } from "./kinds";

type Spelling = (
  key: string,
  part: GradedPart,
) => string | null | undefined | false;

type LayoutSpelling = (layout: Layout) => Layout | null;

const timeout = 120_000;

const checked = allTasks.flatMap(({ id, check }) =>
  check.map((part) => ({ id, part, key: decimalComma(part.expected) })),
);

const isOneExpression = (key: string) =>
  !/[=<>,;]|\\(?:in|pm|leq?|geq?|infty|dots|text|emptyset)(?![a-z])/.test(
    key.replaceAll("{,}", ""),
  );

const formulas = checked.filter(
  ({ part, key }) => kindOf(part) === "value" && isOneExpression(key),
);

const layouts = checked.flatMap(({ id, part, key }) => {
  const kind = kindOf(part);
  const layout = isBoxKind(kind) ? layoutOf(kind, key) : null;
  return layout ? [{ id, part, key, layout }] : [];
});

const answersOf = (spelling: Spelling) =>
  formulas.map((formula) => ({
    ...formula,
    answer: spelling(formula.key, formula.part),
  }));

const layoutAnswersOf = (spelling: LayoutSpelling) =>
  layouts.map(({ layout, ...boxes }) => {
    const spelled = spelling(layout);
    return { ...boxes, answer: spelled && sentOf(spelled) };
  });

const failuresOf = (
  answers: ReturnType<typeof answersOf>,
  expected: "right" | "wrong",
) =>
  compact(
    answers.map(({ id, part, key, answer }) => {
      if (!answer) return null;
      const outcome = gradeParts([part], [answer])[0]?.outcome;
      return outcome !== expected && { id, key, answer, outcome };
    }),
  );

const isWhole = (key: string) => /^-?\d+$/.test(key);

const isZero = (key: string) => key === "0";

const hasVariable = (key: string) =>
  /[a-zA-Z]/.test(key.replace(/\\[a-zA-Z]+|[ei]/g, ""));

const fractionOf = (key: string) =>
  /^\\frac\{(\d+)\}\{(\d+)\}$/.exec(key)?.slice(1);

const changed = (key: string, answer: string) => answer !== key && answer;

const withUnit = (
  key: string,
  { unit }: GradedPart,
  spelled: (name: string) => string,
) =>
  unit &&
  key + unit.replace(/\\text\{([^{}]*)\}/, (_, name: string) => spelled(name));

const equalSpellings: Record<string, Spelling> = {
  "a variable before the equals sign": (key) => `x=${key}`,
  "a function before the equals sign": (key) => `f\\left(x\\right)=${key}`,
  "a derivative before the equals sign": (key) =>
    `f^{\\prime}\\left(x\\right)=${key}`,
  "a large fraction": (key) =>
    changed(key, key.replaceAll("\\frac", "\\dfrac")),
  brackets: (key) => `\\left(${key}\\right)`,
  "a factor of one": (key) => `1\\cdot\\left(${key}\\right)`,
  "a quotient with a colon": (key) => fractionOf(key)?.join(":"),
  "a quotient with a slash": (key) => fractionOf(key)?.join("/"),
  "points between thousands": (key) =>
    isWhole(key) && changed(key, key.replace(/\B(?=(\d{3})+$)/g, ".")),
  "tg and ctg typed as letters": (key) =>
    changed(
      key,
      key
        .replaceAll("\\tan", "\\operatorname{\\mathrm{tg}}")
        .replaceAll("\\cot", "\\operatorname{\\mathrm{ctg}}"),
    ),
  "the typed degree sign": (key) =>
    changed(key, key.replace(/\^(?:\\circ|\{\\circ\})/g, "\\degree")),
  "the unit in letters": (key, part) => withUnit(key, part, (name) => name),
  "the unit as the field sends it": (key, part) =>
    withUnit(key, part, (name) => `\\operatorname{\\mathrm{${name}}}`),
};

const wrongSpellings: Record<string, Spelling> = {
  "twice the value": (key) => !isZero(key) && `2\\cdot\\left(${key}\\right)`,
  "the opposite value": (key) => !isZero(key) && `-\\left(${key}\\right)`,
  "the inverse fraction": (key) => {
    const [a, b] = fractionOf(key) ?? [];
    return a !== b && `\\frac{${b}}{${a}}`;
  },
  "the next whole number": (key) => isWhole(key) && String(BigInt(key) + 1n),
  "a formula plus one": (key) => hasVariable(key) && `${key}+1`,
  "the last of two values": (key) => `x=\\left(${key}\\right)+1;x=${key}`,
  "the last of two values after a comma": (key) =>
    !key.includes("{,}") && `x_1=\\left(${key}\\right)+1{,}x_2=${key}`,
};

const equalLayouts: Record<string, LayoutSpelling> = {
  "values in reverse order": (layout) =>
    layout.kind === "values"
      ? { ...layout, boxes: layout.boxes.toReversed() }
      : null,
};

const wrongLayouts: Record<string, LayoutSpelling> = {
  "one value less": (layout) =>
    layout.kind === "values" && uniq(layout.boxes).length > 1
      ? { ...layout, boxes: layout.boxes.slice(1) }
      : null,
  "the opposite first coordinate": (layout) => {
    if (layout.kind !== "point") return null;
    const [first = "", ...rest] = layout.boxes;
    return isZero(first)
      ? null
      : { ...layout, boxes: [`-\\left(${first}\\right)`, ...rest] };
  },
  "another bracket at the first finite end": (layout) => {
    if (layout.kind !== "interval") return null;
    const at = layout.pieces.findIndex(
      (piece) => isRange(piece) && !isInfiniteEnd(piece.from),
    );
    return at === -1
      ? null
      : {
          ...layout,
          pieces: layout.pieces.map((piece, i) =>
            i === at && isRange(piece)
              ? { ...piece, open: piece.open === "(" ? "[" : "(" }
              : piece,
          ),
        };
  },
};

describe("every key of the content", { timeout }, () => {
  it("is read", () => {
    expect(formulas).not.toEqual([]);
    expect(layouts).not.toEqual([]);
  });

  it.each(Object.entries(equalSpellings))("is right with %s", (_, spelling) => {
    expect(failuresOf(answersOf(spelling), "right")).toEqual([]);
  });

  it.each(Object.entries(equalLayouts))("is right with %s", (_, spelling) => {
    expect(failuresOf(layoutAnswersOf(spelling), "right")).toEqual([]);
  });

  it.each(Object.entries(wrongSpellings))("is wrong as %s", (_, spelling) => {
    expect(failuresOf(answersOf(spelling), "wrong")).toEqual([]);
  });

  it.each(Object.entries(wrongLayouts))("is wrong with %s", (_, spelling) => {
    expect(failuresOf(layoutAnswersOf(spelling), "wrong")).toEqual([]);
  });
});
