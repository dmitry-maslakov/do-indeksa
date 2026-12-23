import { toString as plainText } from "mdast-util-to-string";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { cut } from "./cut";
import { formulaText } from "./formula-text";

const parser = unified().use(remarkParse).use(remarkMath);

type Node = ReturnType<typeof parser.parse>["children"][number];

function flatten(node: Node, math: (value: string) => string): string {
  if (node.type === "math" || node.type === "inlineMath")
    return math(node.value);
  if ("children" in node) {
    return node.children.map((child) => flatten(child, math)).join("");
  }
  return plainText(node);
}

const flat = (source: string, math: (value: string) => string) =>
  parser
    .parse(source)
    .children.map((node) => flatten(node, math))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

const unreadable = "\0";

function prose(source: string) {
  const [text = "", ...rest] = flat(
    source,
    (value) => formulaText(value) ?? unreadable,
  ).split(unreadable);
  if (!rest.length) return text;
  const kept = text.trimEnd().replace(/[.,:;]+$/, "");
  return kept && `${kept}…`;
}

export const excerpt = (source: string) => cut(prose(source), 160);

const previewLength = 140;

export function preview(source: string) {
  const parts = flat(source, (value) => `$${value}$`).split(/(\$[^$]+\$)/);
  let kept = "";
  for (const part of parts) {
    if (kept.length + part.length > previewLength) {
      if (part.startsWith("$")) return kept.trimEnd();
      const length = previewLength - kept.length;
      return (
        kept + part.slice(0, length + 1).replace(/\s*\S*$/, "")
      ).trimEnd();
    }
    kept += part;
  }
  return kept;
}

const nextSentence = /(?<=[.?!]) (?=\p{Lu}|\(?\p{L}+\))/u;

export function headline(source: string) {
  const [first = ""] = prose(source).split(nextSentence);
  return first.replace(/[.,:;]+$/, "");
}
