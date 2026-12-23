import { truncate } from "es-toolkit/compat";

const loose = /(?:[.,:;…\s]| [-+±=<>≤≥≠→∈])+…$/;

export const cut = (text: string, length: number) =>
  truncate(text, { length, separator: " ", omission: "…" }).replace(loose, "…");
