import "server-only";
import { escape as escapeHtml, identity } from "es-toolkit";
import katex from "katex";
import { LRUCache } from "lru-cache";
import { getTask } from "@/features/catalog/tasks";
import { formulaLabel } from "@/lib/formula-label";

export interface Preview {
  html: string;
  label: string;
}

const formulaHtml = (tex: string) =>
  katex.renderToString(tex, { throwOnError: false, output: "html" });

function render(source: string): Preview {
  const parts = source.split(/\$([^$]+)\$/);
  const write = (
    text: (part: string) => string,
    formula: (tex: string) => string,
  ) => parts.map((part, i) => (i % 2 ? formula(part) : text(part))).join("");
  return {
    html: write(escapeHtml, formulaHtml),
    label: write(identity, formulaLabel),
  };
}

const previews = new LRUCache<string, Preview>({
  maxSize: 4 * 1024 * 1024,
  sizeCalculation: ({ html, label }) => html.length + label.length + 1,
});

export function previewOf(id: string) {
  const cached = previews.get(id);
  if (cached) return cached;
  const preview = render(getTask(id)?.preview ?? "");
  previews.set(id, preview);
  return preview;
}
