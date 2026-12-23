import "server-only";
import { escape as escapeHtml, identity } from "es-toolkit";
import katex from "katex";
import { htmlCache } from "@/features/catalog/html-cache";
import { getTask } from "@/features/catalog/tasks";
import { formulaLabel } from "@/lib/formula-label";

export interface Preview {
  html: string;
  label: string;
}

const formulaHtml = (tex: string) =>
  katex.renderToString(tex, { throwOnError: false, output: "html" });

function cached(key: string, render: () => string) {
  const text = htmlCache.get(key) ?? render();
  htmlCache.set(key, text);
  return text;
}

export function previewOf(id: string): Preview {
  const source = getTask(id)?.preview ?? "";
  const parts = source.split(/\$([^$]+)\$/);
  const write = (
    text: (part: string) => string,
    formula: (tex: string) => string,
  ) => parts.map((part, i) => (i % 2 ? formula(part) : text(part))).join("");
  return {
    html: cached(`preview:${source}`, () => write(escapeHtml, formulaHtml)),
    label: cached(`label:${source}`, () => write(identity, formulaLabel)),
  };
}
