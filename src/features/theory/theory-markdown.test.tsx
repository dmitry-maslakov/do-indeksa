import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TheoryMarkdown } from "./theory-markdown";

const render = (source: string) =>
  renderToStaticMarkup(<TheoryMarkdown source={source} variant="topic" />);

describe("theory markdown", () => {
  it("keeps a punctuation mark on the line of its formula", () => {
    expect(render("Neka je $x$, a.")).toMatch(
      /<span class="whitespace-nowrap"><span class="katex">.*<\/span>,<\/span> a\./,
    );
  });
});
