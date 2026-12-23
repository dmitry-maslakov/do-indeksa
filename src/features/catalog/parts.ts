import { compact, uniq } from "es-toolkit";
import { z } from "zod";
import { squash, topLevel } from "@/lib/tex";
import { arityOf } from "./boxes";
import {
  inferKind,
  isYesNo,
  type Kind,
  kindProblem,
  mathKinds,
  type YesNo,
  yesNo,
} from "./kinds";
import type { AnswerSymbol } from "./symbols";

export const maxParts = 6;

export interface PartMarkup {
  expected: string;
  label: string | null;
  part: string | null;
  var: string | null;
  kind: Kind | null;
  unit: string | null;
}

export interface PartLabel {
  kind: Kind | null;
  arity: number;
  symbols: AnswerSymbol[];
  letter: string;
  prefix: string | null;
  suffix: string | null;
  caption: string | null;
}

export const hasBareTex = (label: string) =>
  /[\^_\\{}]/.test(label.replace(/\$+[^$]*\$+/g, ""));

const tex = z
  .string()
  .min(1)
  .refine((source) => !source.includes("$"), "TeX without $…$");

const partFields = {
  part: z
    .string()
    .regex(/^[a-zđ]$/u, "a single lowercase letter")
    .optional(),
  label: z
    .string()
    .refine((label) => !hasBareTex(label), "TeX outside $…$")
    .optional(),
};

const mathPart = z.strictObject({
  ...partFields,
  var: tex.optional(),
  kind: z.enum(mathKinds).optional(),
  unit: tex.optional(),
  expected: z.string().min(1),
});

const yesNoPart = z.strictObject({
  ...partFields,
  kind: z.literal("yesno"),
  expected: z.enum(yesNo),
});

export const partSchema = z.discriminatedUnion("kind", [mathPart, yesNoPart]);

export const markupOf = (part: z.infer<typeof partSchema>) => ({
  expected: part.expected,
  label: part.label ?? null,
  part: part.part ?? null,
  kind: part.kind ?? null,
  var: part.kind === "yesno" ? null : (part.var ?? null),
  unit: part.kind === "yesno" ? null : (part.unit ?? null),
});

const lettered = /^([a-zđ]\))\s*(.*)$/u;

export const statementLetters = (text: string) =>
  uniq(Array.from(text.matchAll(/\*\*([a-zđ]\))\*\*/gu), (m) => m[1] ?? ""));

const word = /^\p{L}\p{Ll}{2,}$/u;
const lowercase = /^\p{Ll}+\.?$/u;

function nameOf(rest: string) {
  const bare = rest.replace(/\s*=\s*$/, "");
  const equation = bare !== rest;
  const words = bare.split(/\s+/);
  const symbol = words.pop() ?? "";
  if (word.test(symbol)) return { caption: bare, symbol: null };
  if (equation && words.length && words.every((w) => lowercase.test(w)))
    return { caption: words.join(" "), symbol };
  const short = rest.length <= 8 && !/\s/.test(bare);
  return short || (equation && rest.length <= 18)
    ? { caption: null, symbol: bare || null }
    : { caption: rest || null, symbol: null };
}

const capital = /^\$?[A-Z](?:\([^)]*\)|_\{?\w+\}?)?\$?$/;

const math = (tex: string) => (tex ? `$${tex}$` : null);

function frame(kind: Kind | null, symbol: string | null, unit: string | null) {
  const braced = kind === "values" || kind === "points";
  const relation =
    braced || (kind === "interval" && !capital.test(symbol ?? ""))
      ? "\\in"
      : "=";
  return {
    prefix: symbol
      ? `${symbol} ${math(braced ? `${relation}\\{` : relation)}`
      : math(braced ? "\\{" : ""),
    suffix: math(compact([braced && "\\}", unit]).join("\\,")),
  };
}

export function labelOf(
  markup: PartMarkup,
  index: number,
  count: number,
  symbols: AnswerSymbol[] = [],
): PartLabel {
  const { label, part, var: variable, unit } = markup;
  const kind = markup.kind ?? inferKind(markup.expected);
  const match = lettered.exec(label ?? "");
  const rest = (match ? (match[2] ?? "") : (label ?? "")).trim();
  const fallback = count > 1 ? `${index + 1}.` : "";
  const { caption, symbol } =
    variable || kind === "yesno"
      ? { caption: rest || null, symbol: variable ? `$${variable}$` : null }
      : nameOf(rest);
  return {
    kind,
    arity:
      kind === "point" || kind === "points" || kind === "sequence"
        ? arityOf(markup)
        : 0,
    symbols,
    letter: part ? `${part})` : (match?.[1] ?? fallback),
    caption,
    ...frame(kind, symbol, unit),
  };
}

const answerText: Record<YesNo, string> = { yes: "da", no: "ne" };

const shownValue = ({ kind, expected }: PartMarkup) =>
  kind === "yesno" && isYesNo(expected)
    ? answerText[expected]
    : `$${expected}$`;

export function resultOf(parts: PartMarkup[]) {
  return parts
    .map((markup, i, all) => {
      const { letter, caption, prefix, suffix } = labelOf(
        markup,
        i,
        all.length,
      );
      return compact([
        letter && `**${letter}**`,
        caption,
        prefix,
        shownValue(markup),
        suffix,
      ]).join(" ");
    })
    .join("\n\n");
}

export function partProblem(markup: PartMarkup, letters: string[]) {
  const { part, kind, expected, var: variable } = markup;
  if (part && !letters.includes(`${part})`)) {
    return `the statement has no part "${part})", it has ${letters.join(" ") || "no lettered parts"}`;
  }
  if (kind !== "yesno") return kindProblem(kind, expected, variable);
}

export const onlyYesNo = (parts: PartMarkup[]) =>
  parts.length > 0 && parts.every((part) => part.kind === "yesno");

const maths = (text: string) => text.match(/\$\$?[^$]+\$\$?/g) ?? [];

const valuesOf = (math: string) =>
  topLevel(squash(math)).flatMap((part) =>
    topLevel(
      (part.split(/=|\\in(?![a-z])/).at(-1) ?? part).replace(
        /^\\\{(.*)\\\}$/,
        "$1",
      ),
    ),
  );

export function answerAddsText(answer: string, expected: string[]) {
  const words = answer
    .replace(/\$[^$]*\$/g, "")
    .replace(/\b(ili|tj|odnosno)\b/gi, "");
  if (/\p{L}{5,}/u.test(words)) return true;
  if (/\\mathbb|[kn]\s*\\in/.test(answer)) return true;
  const items = new Set(expected.flatMap((e) => topLevel(squash(e))));
  return maths(answer).some((math) =>
    valuesOf(math).some((value) => !items.has(value)),
  );
}

export function uncheckedLetters(text: string, parts: PartLabel[]) {
  const checked = new Set(parts.map((p) => p.letter));
  return statementLetters(text).filter((letter) => !checked.has(letter));
}
