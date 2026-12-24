import {
  type BoxKind,
  boxesOf,
  commaParts,
  groupsOf,
  isFilled,
  isInfiniteEnd,
  isRange,
  type Layout,
  layoutOf,
  type Range,
} from "@/features/catalog/answer/boxes";

export type Bracket = Range["open"] | Range["close"];

export const pastedComma = (text: string) =>
  text.replace(/(\d),(?=\d)/g, "$1{,}");

export const trimComma = (latex: string) => latex.replace(/\{,\}$/, "");

export const startOf = (layout: Layout, group: number) =>
  groupsOf(layout).slice(0, group).flat().length;

export function locate(layout: Layout, flat: number) {
  let start = 0;
  const groups = groupsOf(layout);
  for (const [group, boxes] of groups.entries()) {
    if (flat < start + boxes.length)
      return { group, index: flat - start, size: boxes.length };
    start += boxes.length;
  }
  return { group: groups.length, index: 0, size: 0 };
}

const rounded = (piece: Range): Range => ({
  ...piece,
  open: isInfiniteEnd(piece.from) ? "(" : piece.open,
  close: isInfiniteEnd(piece.to) ? ")" : piece.close,
});

export function withBox(layout: Layout, index: number, text: string): Layout {
  let at = -1;
  const set = (box: string) => (++at === index ? text : box);
  switch (layout.kind) {
    case "none":
      return layout;
    case "values":
    case "point":
    case "sequence":
      return { ...layout, boxes: layout.boxes.map(set) };
    case "points":
      return { ...layout, rows: layout.rows.map((row) => row.map(set)) };
    case "interval":
      return {
        ...layout,
        pieces: layout.pieces.map((piece) =>
          isRange(piece)
            ? rounded({ ...piece, from: set(piece.from), to: set(piece.to) })
            : { point: set(piece.point) },
        ),
      };
  }
}

function lastGroupAt(latex: string) {
  if (!latex.endsWith("}")) return -1;
  let depth = 0;
  return latex.split("").findLastIndex((char) => {
    if (char === "}") depth++;
    if (char === "{") depth--;
    return depth === 0;
  });
}

function commaPartsToEnd(latex: string): string[] {
  const parts = commaParts(latex);
  const last = parts.at(-1) ?? "";
  const at = lastGroupAt(last);
  if (at === -1) return parts;
  const [inside, ...outside] = commaPartsToEnd(last.slice(at + 1, -1));
  return [...parts.slice(0, -1), `${last.slice(0, at)}{${inside}}`, ...outside];
}

function typedParts(box: string) {
  const parts = commaPartsToEnd(box);
  return parts.every(isFilled) ? parts : [box];
}

export function splitAtComma(layout: Layout, flat: number): Layout {
  const { group, index, size } = locate(layout, flat);
  const boxes = groupsOf(layout)[group] ?? [];
  if (boxes.slice(index + 1).some(isFilled)) return layout;
  for (let start = 0; start <= index; start++) {
    const typed = boxes.slice(start, index + 1);
    const parts = typed.flatMap(typedParts);
    if (parts.length > typed.length && parts.length <= size - start)
      return parts.reduce(
        (next, part, i) => withBox(next, flat - index + start + i, part),
        layout,
      );
  }
  return layout;
}

export const isOpening = (bracket: Bracket): bracket is Range["open"] =>
  bracket === "(" || bracket === "[";

export function withBracket(
  layout: Layout,
  group: number,
  bracket: Bracket,
): Layout {
  if (layout.kind !== "interval") return layout;
  const square = bracket === "[" || bracket === "]";
  return {
    ...layout,
    pieces: layout.pieces.map((piece, i) => {
      if (i !== group || !isRange(piece)) return piece;
      if (square && isInfiniteEnd(isOpening(bracket) ? piece.from : piece.to))
        return piece;
      return isOpening(bracket)
        ? { ...piece, open: bracket }
        : { ...piece, close: bracket };
    }),
  };
}

export function grown(layout: Layout, arity: number, point = false): Layout {
  switch (layout.kind) {
    case "values":
      return { ...layout, boxes: [...layout.boxes, ""] };
    case "points":
      return { ...layout, rows: [...layout.rows, emptyBoxes(arity)] };
    case "interval":
      return {
        ...layout,
        pieces: [...layout.pieces, point ? { point: "" } : blankRange],
      };
    default:
      return layout;
  }
}

export function shrunk(layout: Layout, group: number): Layout {
  const keep = <T>(list: T[]) =>
    list.length > 1 ? list.filter((_, i) => i !== group) : list;
  switch (layout.kind) {
    case "values":
      return { ...layout, boxes: keep(layout.boxes) };
    case "points":
      return { ...layout, rows: keep(layout.rows) };
    case "interval":
      return { ...layout, pieces: keep(layout.pieces) };
    default:
      return layout;
  }
}

const emptyBoxes = (size: number) => Array.from({ length: size }, () => "");

const blankRange: Range = { open: "(", from: "", to: "", close: ")" };

export function blankLayout(kind: BoxKind, arity: number): Layout {
  switch (kind) {
    case "values":
      return { kind, boxes: [""] };
    case "point":
    case "sequence":
      return { kind, boxes: emptyBoxes(arity) };
    case "points":
      return { kind, rows: [emptyBoxes(arity)] };
    case "interval":
      return { kind, pieces: [blankRange] };
  }
}

export function pastedLayout(kind: BoxKind, text: string, arity: number) {
  const layout = layoutOf(
    kind,
    (kind === "values" ? pastedComma(text) : text)
      .replaceAll("∞", "\\infty")
      .replaceAll("∪", "\\cup")
      .replaceAll("−", "-"),
  );
  if (!layout || boxesOf(layout).length < 2) return null;
  const sized =
    kind === "values" ||
    kind === "interval" ||
    groupsOf(layout).every((boxes) => boxes.length === arity);
  return sized ? layout : null;
}
