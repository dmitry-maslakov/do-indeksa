import Markdown, { type Components, type Options } from "react-markdown";
import type { PluggableList } from "unified";
import { mathSources } from "@/lib/markdown";
import { Formula } from "./formula";

const FormulaSpan: Components["span"] = ({ node }) => {
  const { tex, block, mark } = node?.properties ?? {};
  return (
    <Formula
      tex={String(tex)}
      block={block === true}
      mark={mark ? String(mark) : undefined}
    />
  );
};

interface MathMarkdownProps extends Omit<Options, "remarkPlugins"> {
  plugins?: PluggableList;
}

export function MathMarkdown({
  plugins,
  components,
  ...options
}: MathMarkdownProps) {
  return (
    <Markdown
      {...options}
      remarkPlugins={mathSources(plugins)}
      components={{ ...components, span: FormulaSpan }}
    />
  );
}
