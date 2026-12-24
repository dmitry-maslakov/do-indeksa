import { escapeRegExp } from "es-toolkit";
import { hasPlusMinus, isBoxKind, relation } from "./boxes";
import type { GradedPart } from "./checker";
import { kindOf } from "./kinds";

const script = String.raw`(\{[^{}]*\}|[^{}\\\s])`;

const textbook: [RegExp, string][] = [
  [
    new RegExp(`V_${script}\\^${script}`, "g"),
    String.raw`\frac{($1)!}{($1-($2))!}`,
  ],
  [new RegExp(`C_${script}\\^${script}`, "g"), String.raw`\binom{$1}{$2}`],
  [new RegExp(`P_${script}`, "g"), "($1)!"],
  [/\\operatorname\{\\mathrm\{(\w+)\}\}/g, String.raw`\operatorname{$1}`],
  [/(arc)?\\(?:operatorname|mathrm)\{(arctg|co?tg|tg)\}/g, String.raw`\$1$2 `],
  [/\\(arc)?cotg(?![a-z])/g, String.raw`\$1ctg `],
];

function ratioAsQuotient(latex: string) {
  const [first, second, ...rest] = latex.split(/:(?!=)|\\colon(?![a-z])/);
  return second === undefined || rest.length > 0
    ? latex
    : `${first}\\div ${second}`;
}

export const fromTextbook = (latex: string) =>
  textbook.reduce(
    (tex, [pattern, plain]) => tex.replace(pattern, plain),
    ratioAsQuotient(latex),
  );

const typed = (word: string) =>
  Array.from(word, (char) => `\\\\?${escapeRegExp(char)}`).join("");

function spellingsOf(unit: string) {
  const [name = "", power] = unit.split("^").map(typed);
  const names = String.raw`(?:\\operatorname\{\\mathrm\{${name}\}\}|\\(?:text|mathrm|operatorname)\{\s*${name}\s*\}|${name})`;
  return power ? String.raw`${names}\s*\^\{?${power}\}?` : names;
}

const boxEnd = String.raw`(?=\s*(?:$|[;,)\]]|\\\}|\\right|\\rbrack))`;
const numerator = String.raw`((?:[^{};]|\{(?:[^{};]|\{[^{};]*\})*\})*)`;

function withoutUnit(latex: string, unit: string) {
  const plain = unit.replace(/\\(?:text|mathrm|operatorname)|[{}\\\s]/g, "");
  const [over = "", under] = plain.split("/");
  const bare = latex.replace(
    new RegExp(`(?<!\\\\[a-z]*)${spellingsOf(plain)}${boxEnd}`, "g"),
    "",
  );
  return under
    ? bare.replace(
        new RegExp(
          String.raw`\\frac\{${numerator}${spellingsOf(over)}\}\{${spellingsOf(under)}\}${boxEnd}`,
          "g",
        ),
        "$1",
      )
    : bare;
}

const hasThousands = (expected: string) =>
  /\d{4}/.test(expected) && !/[.^]|\{,\}|\\frac/.test(expected);

const withoutThousands = (latex: string) =>
  latex.replace(/(?<![\d.])[1-9]\d{0,2}(?:\.\d{3})+(?![\d.])/g, (number) =>
    number.replaceAll(".", ""),
  );

const hasAngle = (expected: string) =>
  /\\circ|\\degree|\\pi|arc/.test(expected);

const withoutDegrees = (latex: string) =>
  /sin|cos|tan|cot|tg/.test(latex)
    ? latex
    : latex.replace(/\^\{?\\circ\}?|\\degree|°/g, "");

const anotherValue =
  /;|(?<!\{),|\{,\}(?!\d)|\\(?:lor|vee|land|wedge|text)(?![a-z])/;

const lettersOf = (latex: string) =>
  Array.from(
    latex.replace(/\\(?:left|right)/g, "").matchAll(/\\[A-Za-z]+|[A-Za-z]/g),
    ([letter]) => letter,
  );

function withoutName(latex: string) {
  const name = lettersOf(relation.exec(latex)?.[0] ?? "")[0];
  if (!name) return latex;
  const steps = latex.replace(relation, "").split("=");
  const value = steps.pop() ?? "";
  const isList = steps.some(
    (step) => anotherValue.test(step) || lettersOf(step).includes(name),
  );
  return isList || !value.trim() ? latex : value;
}

const withoutBraces = (latex: string) =>
  latex.replace(
    /^\s*(?:\\left)?\\(?:\{|lbrace)((?:(?!\\cup).)+?)(?:\\right)?\\(?:\}|rbrace)\s*$/,
    "$1",
  );

export function plainAnswer(part: GradedPart, answer: string) {
  const { expected, unit } = part;
  let latex = unit ? withoutUnit(answer, unit) : answer;
  if (hasThousands(expected)) latex = withoutThousands(latex);
  if (!hasAngle(expected)) latex = withoutDegrees(latex);
  const keepsNames =
    isBoxKind(kindOf(part)) || hasPlusMinus(expected) || expected.includes("=");
  return keepsNames ? latex : withoutBraces(withoutName(latex));
}
