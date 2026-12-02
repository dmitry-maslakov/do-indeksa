import { describe, expect, it } from "vitest";
import { excerpt, headline, preview, renderMarkdown } from "./markdown";

describe("excerpt", () => {
  it("joins paragraphs with a space", () => {
    expect(excerpt("a\n\nb")).toBe("a b");
  });

  it("cuts long text at a word boundary", () => {
    const text = excerpt("reč ".repeat(60).trim());
    expect(text.length).toBeLessThanOrEqual(160);
    expect(text).toMatch(/ reč…$/);
  });

  it("keeps short text unchanged", () => {
    expect(excerpt("Odrediti moduo.")).toBe("Odrediti moduo.");
  });

  it("keeps formulas that are plain text", () => {
    expect(excerpt("Stranica je $13$, a tačka $A(1,-1)$.")).toBe(
      "Stranica je 13, a tačka A(1,-1).",
    );
  });

  it("ends before the first formula with markup", () => {
    expect(excerpt("Data je jednačina $x^2=1$, $m=2$.")).toBe(
      "Data je jednačina…",
    );
    expect(excerpt("Rešiti jednačinu:\n\n$$4^{x}=2.$$")).toBe(
      "Rešiti jednačinu…",
    );
    expect(excerpt("Odrediti **broj $\\sqrt{2}$** i $3$.")).toBe(
      "Odrediti broj…",
    );
  });

  it("is empty when the statement opens with a formula", () => {
    expect(excerpt("$\\pi$ je broj.")).toBe("");
  });
});

describe("headline", () => {
  it("takes the first sentence of the first block", () => {
    expect(headline("Dat je broj $13$. Naći ga.\n\nDrugi blok.")).toBe(
      "Dat je broj 13",
    );
    expect(headline("Rešiti jednačinu\n\n$$x=1.$$")).toBe("Rešiti jednačinu");
  });

  it("ends before a formula with markup", () => {
    expect(headline("Data je funkcija $f(x)=x^2$.")).toBe("Data je funkcija…");
    expect(headline("Odrediti **broj $\\sqrt{2}$** i $3$.")).toBe(
      "Odrediti broj…",
    );
  });

  it("is empty when the statement opens with a formula", () => {
    expect(headline("$x^2=1$ je jednačina.")).toBe("");
  });

  it("names a method by its words", () => {
    expect(headline("Smena $t = \\log_a f(x)$")).toBe("Smena…");
    expect(headline("Površina ispod grafika i $x$-ose")).toBe(
      "Površina ispod grafika i x-ose",
    );
  });
});

describe("preview", () => {
  it("keeps formulas as inline LaTeX and drops markup", () => {
    expect(preview("Odrediti **broj $\\sqrt{2}$** i $3$.")).toBe(
      "Odrediti broj $\\sqrt{2}$ i $3$.",
    );
  });

  it("puts display formulas inline", () => {
    expect(preview("Rešiti jednačinu:\n\n$$\n4^{x}=2.\n$$")).toBe(
      "Rešiti jednačinu: $4^{x}=2.$",
    );
  });

  it("cuts long text between words", () => {
    expect(preview(`Neka je $x$ ${"reč ".repeat(40)}`)).toBe(
      `Neka je $x$ ${"reč ".repeat(31)}reč`,
    );
  });

  it("cuts between words after a formula", () => {
    expect(preview(`${"reč ".repeat(33)}$x$ označen je`)).toBe(
      `${"reč ".repeat(33)}$x$`,
    );
  });

  it("drops a formula that does not fit whole", () => {
    expect(preview(`${"reč ".repeat(34)}$x^{2}+1$`)).toBe(
      "reč ".repeat(34).trimEnd(),
    );
  });
});

describe("rendered formulas", () => {
  const rendered = renderMarkdown("Neka je $\\log_2 x$.", "test");

  it("keep their text only in MathML", async () => {
    const html = await rendered;
    expect(html).not.toContain("<annotation");
    expect(html.replace(/<[^>]+>/g, "")).toBe("Neka je log\u20612x.");
  });

  it("draw the visible glyphs from attributes", async () => {
    const glyphs = [...(await rendered).matchAll(/data-text="([^"]*)"/g)];
    expect(glyphs.map(([, text]) => text).join("")).toBe("log2\u200bx");
  });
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
