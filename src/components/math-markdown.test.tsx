import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { renderMarkdown } from "@/lib/markdown";
import { MathMarkdown } from "./math-markdown";

describe("math markdown", () => {
  it.each([
    "Neka je $x<y$ i $a=b+c$, a $(z)$).",
    "**Rešenje:** $\\frac{1}{2}$ i $$\\sqrt{x}$$.",
    "Važi\n\n$$\na>b,\\qquad \\text{za } x\\in\\mathbb{R}\n$$",
  ])("draws %j like the ready html", async (source) => {
    expect(
      renderToStaticMarkup(<MathMarkdown>{source}</MathMarkdown>),
    ).toContain(await renderMarkdown(source, "test"));
  });
});
