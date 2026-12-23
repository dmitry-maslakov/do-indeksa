import type { Root } from "mdast";
import type { PluggableList, Plugin } from "unified";
import { visit } from "unist-util-visit";
import { markdown, renderMarkdown } from "./markdown";

const unrendered = /\S*(?:[\\$^*]|[\p{L}\d]_|\p{Script=Cyrillic})\S*/u;

const rejectUnrendered: Plugin<[], Root> = () => (tree, file) => {
  visit(tree, ["html", "text"], (node) => {
    if (node.type === "html") file.fail(`raw html "${node.value}"`, node);
    if (node.type !== "text") return;
    const [word] = unrendered.exec(node.value) ?? [];
    if (word) file.fail(`raw markup or cyrillic letter in "${word}"`, node);
  });
};

export function markdownCheck(plugins: PluggableList = []) {
  const renderer = markdown([...plugins, rejectUnrendered]);
  return async (sources: string[], origin: string) => {
    for (const source of sources)
      await renderMarkdown(source, origin, renderer);
    return true;
  };
}
