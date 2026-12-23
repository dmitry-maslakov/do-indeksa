import type { Root } from "hast";
import type { Plugin } from "unified";
import { visit } from "unist-util-visit";
import { MathMarkdown } from "@/components/math-markdown";
import { contentLang } from "@/lib/site";
import { Block } from "./block";
import { theoryPlugins } from "./blocks";

interface Figure {
  src: string;
  width: number;
  height: number;
}

const placeImages: Plugin<[Record<string, Figure>], Root> =
  (images) => (tree) => {
    visit(tree, { tagName: "img" }, (node) => {
      Object.assign(node.properties, images[String(node.properties.src)]);
    });
  };

interface TheoryMarkdownProps {
  source: string;
  variant: "topic" | "method";
  images?: Record<string, Figure>;
}

export function TheoryMarkdown({
  source,
  variant,
  images = {},
}: TheoryMarkdownProps) {
  return (
    <div className="theory" data-variant={variant} lang={contentLang}>
      <MathMarkdown
        plugins={theoryPlugins}
        rehypePlugins={[[placeImages, images]]}
        components={{
          div: ({ node, children }) => (
            <Block
              name={String(node?.properties.dataBlock)}
              tagged={variant === "topic"}
            >
              {children}
            </Block>
          ),
        }}
      >
        {source}
      </MathMarkdown>
    </div>
  );
}

export function InlineMarkdown({ source }: { source: string }) {
  return (
    <span lang={contentLang}>
      <MathMarkdown disallowedElements={["p"]} unwrapDisallowed>
        {source}
      </MathMarkdown>
    </span>
  );
}
