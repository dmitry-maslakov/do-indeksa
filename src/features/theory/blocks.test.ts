import { describe, expect, it } from "vitest";
import { markdown, renderMarkdown } from "@/lib/markdown";
import { markdownCheck } from "@/lib/markdown-check";
import { images, keepSections, sections, theoryPlugins } from "./blocks";

const theoryMarkdown = markdown(theoryPlugins);

const render = (source: string) =>
  renderMarkdown(source, "theory.md", theoryMarkdown);

describe("theory markdown", () => {
  it("marks known blocks", async () => {
    expect(await render(":::remember\nTekst.\n:::")).toBe(
      '<div data-block="remember"><p>Tekst.</p></div>',
    );
  });

  it("rejects unknown directives", async () => {
    await expect(render(":::napomena\nTekst.\n:::")).rejects.toThrow(
      'unknown directive "napomena"',
    );
    await expect(render("Odnos a:b.")).rejects.toThrow('unknown directive "b"');
  });

  it("rejects raw markup inside a block", async () => {
    await expect(
      markdownCheck(theoryPlugins)(
        [":::remember\nBroj x_1.\n:::"],
        "theory.md",
      ),
    ).rejects.toThrow('theory.md: raw markup or cyrillic letter in "x_1."');
  });

  it("gives sections the ids it lists", async () => {
    const source = "Uvod.\n\n## Jednačine\n\nTekst.\n\n### Detalj";
    expect(sections(source)).toEqual([{ id: "jednacine", title: "Jednačine" }]);
    expect(await render(source)).toContain('<h2 id="jednacine">');
  });

  it("keeps the introduction and the sections it is given", () => {
    const source = "Uvod.\n\n## Prvi\n\nA.\n\n## Drugi\n\nB.\n\n## Treći\n\nC.";
    expect(keepSections(source, ["prvi", "treci"])).toBe(
      "Uvod.\n\n## Prvi\n\nA.\n\n## Treći\n\nC.",
    );
    expect(keepSections(source, ["drugi"])).toBe("Uvod.\n\n## Drugi\n\nB.\n\n");
  });

  it("lists images", () => {
    expect(images("Tekst.\n\n![Grafik](graph.svg)")).toEqual(["graph.svg"]);
  });
});
