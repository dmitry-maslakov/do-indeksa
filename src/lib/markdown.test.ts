import { describe, expect, it } from "vitest";
import { labelledMarkdown, renderMarkdown } from "./markdown";

describe("rendered formulas", () => {
  const rendered = renderMarkdown("Neka je $\\log_2 x$.", "test");

  it("keep their text only in MathML", async () => {
    const html = await rendered;
    expect(html).not.toContain("<annotation");
    expect(html.replace(/<[^>]+>/g, "")).toBe("Neka je log\u20612x.");
  });

  it.each([
    ["\\frac{x}{2}", "\\frac{x}{2}"],
    ["x<y", "x&lt;y"],
    ["f'(x)", "f&#x27;(x)"],
    ['\\text{"a"}', "\\text{&quot;a&quot;}"],
  ])("keep the source %s in an attribute", async (tex, attribute) => {
    expect(await renderMarkdown(`$${tex}$`, "test")).toContain(
      `<span class="katex-mathml" data-tex="${attribute}">`,
    );
  });

  it("draw the visible glyphs from attributes", async () => {
    const glyphs = [...(await rendered).matchAll(/data-text="([^"]*)"/g)];
    expect(glyphs.map(([, text]) => text).join("")).toBe("log2\u200bx");
  });
});

it("names the source of a formula that KaTeX rejects", async () => {
  await expect(renderMarkdown("$\\frac{1$", "eks-001")).rejects.toThrow(
    /^eks-001: KaTeX parse error/,
  );
});

describe("punctuation after a formula", () => {
  it("stays on the formula's line", async () => {
    expect(await renderMarkdown("Neka je $x$, a $(y)$).", "test")).toMatch(
      /^<p>Neka je <span class="whitespace-nowrap"><span class="katex">.+?<\/span>,<\/span> a <span class="whitespace-nowrap"><span class="katex">.+<\/span>\)\.<\/span><\/p>$/,
    );
  });

  it("lets a long formula wrap before its last part", async () => {
    expect(await renderMarkdown("$a=b$,", "test")).toContain(
      '<span class="katex-html" aria-hidden="true"><span class="whitespace-normal"><span class="katex-base">',
    );
  });

  it("leaves a formula followed by a word alone", async () => {
    expect(await renderMarkdown("$x$ i $y$-osa", "test")).not.toContain(
      "whitespace",
    );
  });
});

it("names a formula only in labelled markdown", async () => {
  const source = "$x<15^\\circ$";
  expect(await renderMarkdown(source, "test", labelledMarkdown)).toContain(
    '<math aria-label="x&lt;15°" ',
  );
  expect(await renderMarkdown(source, "test")).not.toContain("aria-label");
});

describe("display formulas", () => {
  it.each([
    "tekst $$x$$ tekst",
    "Rešiti\n\n$$x^2=0.$$",
    "Rešiti\n\n$$\nx^2=0.\n$$",
  ])("draws %j on its own line", async (source) => {
    const html = await renderMarkdown(source, "test");
    expect(html.match(/class="katex-display"/g)).toHaveLength(1);
  });

  it("leaves $x$ in its sentence", async () => {
    expect(await renderMarkdown("tekst $x$ tekst", "test")).not.toContain(
      "katex-display",
    );
  });
});
