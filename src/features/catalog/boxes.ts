import { groupOf, squash, topLevel } from "@/lib/tex";
import { isEmptySet, isInfinite, type Kind, kindOf } from "./kinds";

export type BoxKind = Exclude<Kind, "value" | "yesno">;

export interface Range {
  open: "(" | "[";
  from: string;
  to: string;
  close: ")" | "]";
}

export type Piece = Range | { point: string };

export type Layout =
  | { kind: "none" }
  | { kind: "values"; boxes: string[] }
  | { kind: "point"; boxes: string[] }
  | { kind: "sequence"; boxes: string[] }
  | { kind: "points"; rows: string[][] }
  | { kind: "interval"; pieces: Piece[] };

export const reasons = [
  "fraction",
  "bracket",
  "end",
  "coordinate",
  "decimal",
  "expression",
  "item",
] as const;

export type Reason = (typeof reasons)[number];

export const refusals = [...reasons, "form", "value"] as const;

export type Refusal = (typeof refusals)[number];

export interface Problem {
  box: number;
  reason: Reason;
}

interface Shape {
  expected: string;
  kind?: Kind | null;
  var?: string | null;
}

export const noSolution = "\\emptyset";
const pairArity = 2;
const separators = ";,";
const argument = String.raw`(?:\\left)?\([^()=]*\)`;
const letter = String.raw`(?:\\[A-Za-z]+|[A-Za-z])(?:_\{[^}]*\}|_\w)?`;
const superscript = String.raw`'+|\^\{?(?:\\prime)+\}?|\^\{-1\}(?=${argument})`;

export const relation = new RegExp(
  String.raw`^\s*(?:${argument}|(?:\\left)?\|${letter}(?:\\right)?\||${letter}(?:${superscript})?(?:${argument})?)\s*(?:=|\\in(?![a-z]))\s*`,
);

export const isBoxKind = (kind: Kind | null): kind is BoxKind =>
  kind !== null && kind !== "value" && kind !== "yesno";

export const decimalComma = (latex: string) =>
  latex.replace(/(\d)\.(?=\d)/g, "$1{,}");

export const isFilled = (box: string) =>
  box.replaceAll("\\placeholder{}", "").trim() !== "";

export const commaParts = (latex: string) =>
  topLevel(latex.replaceAll("{,}", ";"), ";").map((part) =>
    part.replaceAll(";", "{,}").trim(),
  );

export const hasDecimalComma = (latex: string) => commaParts(latex).length > 1;

export const isRange = (piece: Piece): piece is Range => "from" in piece;

export const isInfiniteEnd = (end: string) => isInfinite(squash(end));

export const boxesOfPiece = (piece: Piece) =>
  isRange(piece) ? [piece.from, piece.to] : [piece.point];

export function groupsOf(layout: Layout): string[][] {
  switch (layout.kind) {
    case "none":
      return [];
    case "values":
      return layout.boxes.map((box) => [box]);
    case "point":
    case "sequence":
      return [layout.boxes];
    case "points":
      return layout.rows;
    case "interval":
      return layout.pieces.map(boxesOfPiece);
  }
}

export const boxesOf = (layout: Layout) => groupsOf(layout).flat();

const tuple = (boxes: string[]) => `(${boxes.join(";")})`;

const span = ({ open, from, to, close }: Range) =>
  `${open}${from};${to}${close}`;

export function sentOf(layout: Layout) {
  if (layout.kind === "none") return noSolution;
  if (!boxesOf(layout).some(isFilled)) return "";
  switch (layout.kind) {
    case "values":
    case "sequence":
      return layout.boxes.join(";");
    case "point":
      return tuple(layout.boxes);
    case "points":
      return layout.rows.map(tuple).join(";");
    case "interval":
      return layout.pieces
        .map((piece) => (isRange(piece) ? span(piece) : `\\{${piece.point}\\}`))
        .join("\\cup");
  }
}

const tidy = (latex: string) =>
  latex
    .replace(/\\left|\\right/g, "")
    .replace(/\\[ ,;!]/g, " ")
    .replaceAll("\\lbrack", "[")
    .replaceAll("\\rbrack", "]")
    .replaceAll("\\lbrace", "\\{")
    .replaceAll("\\rbrace", "\\}")
    .trim();

const unbrace = (latex: string) => /^\\\{(.*)\\\}$/s.exec(latex)?.[1] ?? latex;

const trimmed = (items: string[]) => items.map((item) => item.trim());

const spread = (items: string[]) =>
  items.length === 1 ? commaParts(items[0] ?? "") : trimmed(items);

const plusMinusSign = /\\(pm|mp)(?![a-z])\s*/g;

export const hasPlusMinus = (latex: string) =>
  latex.search(plusMinusSign) !== -1;

const signed = (item: string, plusMinus: string, minusPlus: string) =>
  item
    .replace(plusMinusSign, (_, sign) =>
      sign === "pm" ? plusMinus : minusPlus,
    )
    .replace(/^\+/, "");

const bothSigns = (item: string) =>
  hasPlusMinus(item)
    ? [signed(item, "+", "-"), signed(item, "-", "+")]
    : [item];

function tupleOf(latex: string) {
  const group = groupOf(latex, separators);
  return spread(group ? group.items : topLevel(latex, separators));
}

function piecesOf(latex: string): Piece[] | null {
  const pieces: Piece[] = [];
  for (const source of topLevel(latex.replaceAll("\\cup", ";"), ";")) {
    const piece = source.trim();
    if (piece.startsWith("\\{")) {
      const points = topLevel(unbrace(piece), separators);
      pieces.push(...trimmed(points).map((point) => ({ point })));
      continue;
    }
    const group = groupOf(piece, separators);
    const ends = spread(group?.items ?? []);
    if (!group || ends.length !== 2) return null;
    const [from = "", to = ""] = ends;
    pieces.push({
      open: group.open === "[" ? "[" : "(",
      from,
      to,
      close: group.close === "]" ? "]" : ")",
    });
  }
  return pieces;
}

export function layoutOf(kind: BoxKind, text: string): Layout | null {
  const latex = tidy(text).replace(relation, "").trim();
  if (isEmptySet(squash(latex))) {
    return kind === "values" || kind === "interval" ? { kind: "none" } : null;
  }
  switch (kind) {
    case "values":
      return {
        kind,
        boxes: trimmed(topLevel(unbrace(latex), separators)).flatMap(bothSigns),
      };
    case "point":
      return { kind, boxes: tupleOf(latex) };
    case "sequence":
      return { kind, boxes: trimmed(topLevel(latex, separators)) };
    case "points":
      return {
        kind,
        rows: topLevel(latex, separators).map((row) => tupleOf(row.trim())),
      };
    case "interval": {
      const pieces = piecesOf(latex);
      return pieces && { kind, pieces };
    }
  }
}

export function arityOf(part: Shape) {
  const declared = part.var && groupOf(squash(part.var))?.items.length;
  if (declared) return declared;
  const kind = kindOf(part);
  const layout = isBoxKind(kind) ? layoutOf(kind, part.expected) : null;
  if (layout?.kind === "sequence") return layout.boxes.length;
  if (layout?.kind !== "point" && layout?.kind !== "points") return pairArity;
  return groupsOf(layout)[0]?.length ?? pairArity;
}

export function sentForm(part: Shape) {
  const kind = kindOf(part);
  if (!isBoxKind(kind)) return decimalComma(part.expected);
  const layout = layoutOf(kind, decimalComma(part.expected));
  return layout && sentOf(layout);
}
