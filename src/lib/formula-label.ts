import { sumBy } from "es-toolkit";
import type { Element, Nodes } from "hast";
import { fromHtml } from "hast-util-from-html";
import katex from "katex";

const applied = "\u2061";
const negativeSpace = /\s*\u2063/g;

function leavesOf(node: Nodes): number {
  if (node.type === "text")
    return node.value.replaceAll(applied, "").trim() ? 1 : 0;
  return "children" in node ? sumBy(node.children, leavesOf) : 0;
}

const endsInItem = /[\p{L}\p{N}]$/u;
const startsWithItem = /^[\p{L}\p{N}√(]/u;
const endsInScript = /[/^_√\]][\p{L}\p{N}]+$/u;
const startsWithFraction = /^[\p{L}\p{N}]+\//u;

const joined = (texts: string[]) =>
  texts.reduce(
    (left, right) =>
      endsInItem.test(left) &&
      startsWithItem.test(right) &&
      (endsInScript.test(left) || startsWithFraction.test(right))
        ? `${left} ${right}`
        : left + right,
    "",
  );

function grouped(node?: Nodes) {
  const text = textOf(node).trim();
  return !node || leavesOf(node) < 2 || /^\([^()]*\)$/.test(text)
    ? text
    : `(${text})`;
}

function raised(node?: Nodes) {
  const text = textOf(node).trim();
  if (text === "∘") return "°";
  return /^′+$/.test(text) ? text : `^${grouped(node)}`;
}

type Writer = (parts: Element["children"], node: Element) => string;

const withIndex: Writer = ([base, index]) =>
  `${grouped(base)}_${grouped(index)}`;

const withBoth: Writer = ([base, index, power]) =>
  `${grouped(base)}_${grouped(index)}${raised(power)}`;

const writers: Record<string, Writer> = {
  annotation: () => "",
  mspace: () => " ",
  mtable: (rows) => rows.map(textOf).join("; "),
  mtr: (cells) => cells.map(textOf).join(" "),
  mfrac: ([top, bottom], { properties }) =>
    properties.linethickness === "0px"
      ? `${textOf(top)}; ${textOf(bottom)}`
      : `${grouped(top)}/${grouped(bottom)}`,
  msqrt: ([base]) => `√${grouped(base)}`,
  mroot: ([base, degree]) => `√[${textOf(degree)}]${grouped(base)}`,
  msub: withIndex,
  munder: withIndex,
  msup: ([base, power]) => grouped(base) + raised(power),
  mover: ([base, mark], { properties }) =>
    grouped(base) + (properties.accent ? textOf(mark) : raised(mark)),
  msubsup: withBoth,
  munderover: withBoth,
};

function textOf(node?: Nodes): string {
  if (node?.type === "text")
    return node.value.replace(negativeSpace, "").replaceAll(applied, " ");
  if (!node || !("children" in node)) return "";
  const write = node.type === "element" && writers[node.tagName];
  return write ? write(node.children, node) : joined(node.children.map(textOf));
}

export const formulaLabel = (tex: string) =>
  textOf(
    fromHtml(
      katex.renderToString(tex, { output: "mathml", throwOnError: false }),
      { fragment: true },
    ),
  )
    .replace(/\s+/g, " ")
    .trim();
