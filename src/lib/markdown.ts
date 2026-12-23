import type { Element, ElementContent, Root } from "hast";
import rehypeKatex from "rehype-katex";
import rehypeStringify from "rehype-stringify";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { type PluggableList, type Plugin, unified } from "unified";
import { SKIP, visit } from "unist-util-visit";

const hasClass = (node: Element, name: string) => {
  const classes = node.properties.className;
  return Array.isArray(classes) && classes.includes(name);
};

const glyph = (text: string): Element => ({
  type: "element",
  tagName: "span",
  properties: { dataText: text },
  children: [],
});

const drawGlyphs = (html: Element) =>
  visit(html, "text", (text, index, parent) => {
    if (parent?.type !== "element" || index === undefined) return;
    if (parent.children.length > 1) {
      parent.children[index] = glyph(text.value);
      return;
    }
    parent.properties.dataText = text.value;
    parent.children = [];
  });

const mathTextOnce: Plugin<[], Root> = () => (tree) => {
  visit(tree, "element", (node, index, parent) => {
    if (node.tagName === "annotation" && parent && index !== undefined) {
      parent.children.splice(index, 1);
      return index;
    }
    if (!hasClass(node, "katex-html")) return;
    drawGlyphs(node);
    return SKIP;
  });
};

const span = (className: string, children: ElementContent[]): Element => ({
  type: "element",
  tagName: "span",
  properties: { className: [className] },
  children,
});

const punctuation = /^[,.;:!?)]+/;

const isHtml = (node: ElementContent): node is Element =>
  node.type === "element" && hasClass(node, "katex-html");

const keepPunctuation: Plugin<[], Root> = () => (tree) => {
  visit(tree, "element", (node, index, parent) => {
    if (!hasClass(node, "katex") || !parent || index === undefined) return;
    const next = parent.children[index + 1];
    if (next?.type !== "text") return SKIP;
    const [mark] = punctuation.exec(next.value) ?? [];
    if (!mark) return SKIP;
    next.value = next.value.slice(mark.length);
    const html = node.children.find(isHtml);
    if (html && html.children.length > 1)
      html.children = [
        span("whitespace-normal", html.children.slice(0, -1)),
        ...html.children.slice(-1),
      ];
    parent.children[index] = span("whitespace-nowrap", [
      node,
      { type: "text", value: mark },
    ]);
    return SKIP;
  });
};

export const mathPlugins: PluggableList = [
  [rehypeKatex, { strict: "error" }],
  mathTextOnce,
  keepPunctuation,
];

export const markdown = (plugins: PluggableList = []) =>
  unified()
    .use(remarkParse)
    .use(remarkMath)
    .use(plugins)
    .use(remarkRehype)
    .use(mathPlugins)
    .use(rehypeStringify);

const processor = markdown();

export async function renderMarkdown(
  source: string,
  origin: string,
  renderer = processor,
) {
  const file = await renderer.process(source);
  const [problem] = file.messages;
  if (problem) throw new Error(`${origin}: ${problem.reason}`);
  return String(file);
}
