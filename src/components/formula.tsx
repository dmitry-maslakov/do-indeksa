"use client";

import { type FormulaSource, formulaHtml } from "@/lib/formula-html";
import { preloadFonts } from "./math-fonts";

export function Formula(source: FormulaSource) {
  preloadFonts();
  const { className, html } = formulaHtml(source);
  const formula = (
    <span className={className} dangerouslySetInnerHTML={{ __html: html }} />
  );
  if (!source.mark) return formula;
  return (
    <span className="whitespace-nowrap">
      {formula}
      {source.mark}
    </span>
  );
}
