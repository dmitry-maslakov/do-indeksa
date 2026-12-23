import { escape as escapeHtml } from "es-toolkit";
import type { Element } from "hast";
import type { Root, RootContent } from "mdast";
import rehypeStringify from "rehype-stringify";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { type PluggableList, type Plugin, unified } from "unified";
import { visit } from "unist-util-visit";
import { type FormulaSource, formulaHtml } from "./formula-html";
import { formulaLabel } from "./formula-label";

function takeMark(next?: RootContent) {
  if (next?.type !== "text") return;
  const [mark] = /^[,.;:!?)]+/.exec(next.value) ?? [];
  if (mark) next.value = next.value.slice(mark.length);
  return mark;
}

const formulas: Plugin<[(source: FormulaSource) => Element], Root> =
  (draw) => (tree, file) => {
    visit(tree, (node, index, parent) => {
      if (node.type !== "inlineMath" && node.type !== "math") return;
      const block =
        node.type === "math" ||
        String(file).startsWith("$$", node.position?.start.offset);
      const next = parent?.children[(index ?? 0) + 1];
      const mark = block ? undefined : takeMark(next);
      const formula = draw({ tex: node.value, block, mark });
      node.data = {
        hName: formula.tagName,
        hProperties: formula.properties,
        hChildren: formula.children,
      };
    });
  };

const span = (className: string, children: Element["children"]): Element => ({
  type: "element",
  tagName: "span",
  properties: { className: [className] },
  children,
});

function drawnFormula(source: FormulaSource, label?: string) {
  const { className, html } = formulaHtml(source);
  const value = label
    ? html.replace("<math", (tag) => `${tag} aria-label="${escapeHtml(label)}"`)
    : html;
  const formula = span(className, [{ type: "raw", value }]);
  return source.mark
    ? span("whitespace-nowrap", [formula, { type: "text", value: source.mark }])
    : formula;
}

const labelledFormula = (source: FormulaSource) =>
  drawnFormula(source, formulaLabel(source.tex));

const sourceOf = ({ tex, block, mark }: FormulaSource): Element => ({
  type: "element",
  tagName: "span",
  properties: { tex, block, mark },
  children: [],
});

const mathWith = (
  draw: (source: FormulaSource) => Element,
  plugins: PluggableList,
): PluggableList => [remarkMath, ...plugins, [formulas, draw]];

export const mathSources = (plugins: PluggableList = []) =>
  mathWith(sourceOf, plugins);

export const markdown = (
  plugins: PluggableList = [],
  draw: (source: FormulaSource) => Element = drawnFormula,
) =>
  unified()
    .use(remarkParse)
    .use(mathWith(draw, plugins))
    .use(remarkRehype)
    .use(rehypeStringify, { allowDangerousHtml: true });

const processor = markdown();

export const labelledMarkdown = markdown([], labelledFormula);

export async function renderMarkdown(
  source: string,
  origin: string,
  renderer = processor,
) {
  try {
    return String(await renderer.process(source));
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    throw new Error(`${origin}: ${reason}`, { cause });
  }
}
