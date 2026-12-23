import katex from "katex";

export interface FormulaSource {
  tex: string;
  block: boolean;
  mark?: string;
}

export const keepTex = (html: string) =>
  html.replace(
    /<span class="katex-mathml">(.*)<annotation[^>]*>(.*)<\/annotation>/s,
    '<span class="katex-mathml" data-tex="$2">$1',
  );

const drawGlyphs = (html: string) =>
  html
    .replace(/(<span[^<>]*)>([^<>]+)<\/span>/g, '$1 data-text="$2"></span>')
    .replace(/>([^<>]+)</g, '><span data-text="$1"></span><');

const base = '<span class="katex-base">';

function holdLastBase(html: string) {
  const first = html.indexOf(base);
  const last = html.lastIndexOf(base);
  if (first === last) return html;
  return `${html.slice(0, first)}<span class="whitespace-normal">${html.slice(first, last)}</span>${html.slice(last)}`;
}

export function formulaHtml({ tex, block, mark }: FormulaSource) {
  const className = block ? "katex-display" : "katex";
  const html = keepTex(
    katex.renderToString(tex, { displayMode: block, strict: "error" }),
  ).slice(`<span class="${className}">`.length, -"</span>".length);
  const drawn = html.indexOf('<span class="katex-html"');
  const glyphs = drawGlyphs(html.slice(drawn));
  return {
    className,
    html: html.slice(0, drawn) + (mark ? holdLastBase(glyphs) : glyphs),
  };
}
