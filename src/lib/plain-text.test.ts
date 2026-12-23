import { describe, expect, it } from "vitest";
import { excerpt, headline, preview } from "./plain-text";

describe("excerpt", () => {
  it("joins paragraphs with a space", () => {
    expect(excerpt("a\n\nb")).toBe("a b");
  });

  it("cuts long text at a word boundary", () => {
    const text = excerpt("reč ".repeat(60).trim());
    expect(text.length).toBeLessThanOrEqual(160);
    expect(text).toMatch(/ reč…$/);
  });

  it("leaves no operator or colon before the cut", () => {
    const words = "reč ".repeat(38);
    expect(excerpt(`${words}$x+2yz=0$`)).toBe(`${words}x…`);
    expect(excerpt(`${words}reč: $xyz+2=0$`)).toBe(`${words}reč…`);
  });

  it("keeps short text unchanged", () => {
    expect(excerpt("Odrediti moduo.")).toBe("Odrediti moduo.");
  });

  it("writes formulas as text", () => {
    expect(excerpt("Stranica je $13$, a tačka $A(1,-1)$.")).toBe(
      "Stranica je 13, a tačka A(1,-1).",
    );
    expect(excerpt("Rešiti jednačinu:\n\n$$4^{x}=2.$$")).toBe(
      "Rešiti jednačinu: 4^x = 2.",
    );
    expect(excerpt("Odrediti **broj $\\sqrt{2}$** i $3$.")).toBe(
      "Odrediti broj √2 i 3.",
    );
  });

  it("ends before the first formula without a text", () => {
    expect(excerpt("Data je jednačina: $z=\\overline{z}$, $m=2$.")).toBe(
      "Data je jednačina…",
    );
    expect(excerpt("U trouglu $ABC$ je $\\overrightarrow{AB}=2$.")).toBe(
      "U trouglu ABC je…",
    );
  });

  it("is empty when the statement opens with such a formula", () => {
    expect(excerpt("$\\overline{z}$ je broj.")).toBe("");
  });
});

describe("headline", () => {
  it("takes the first sentence of the statement", () => {
    expect(headline("Dat je broj $13$. Naći ga.\n\nDrugi blok.")).toBe(
      "Dat je broj 13",
    );
    expect(headline("Rešiti jednačinu\n\n$$4^{x}=2.$$\n\nObrazložiti.")).toBe(
      "Rešiti jednačinu 4^x = 2",
    );
  });

  it("goes on after a factorial and an ordinal", () => {
    expect(headline("Naći $\\frac{n!}{2}$ za 3. član. Zatim zbir.")).toBe(
      "Naći (n!)/2 za 3. član",
    );
  });

  it("ends before the parts of the statement", () => {
    expect(headline("Dat je broj $z$.\n\n**a)** Naći ga.")).toBe(
      "Dat je broj z",
    );
  });

  it("ends before a formula without a text", () => {
    expect(headline("Dat je broj $z=\\overline{w}$. Naći ga.")).toBe(
      "Dat je broj…",
    );
  });

  it("is empty when the statement opens with such a formula", () => {
    expect(headline("$\\overline{z}=1$ je jednačina.")).toBe("");
  });

  it("names a method by its words", () => {
    expect(headline("Smena $t = \\log_a f(x)$")).toBe("Smena t = log_a f(x)");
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
