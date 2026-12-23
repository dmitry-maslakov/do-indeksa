import "katex/dist/katex.min.css";
import { preload } from "react-dom";

const fonts = [
  new URL("katex/dist/fonts/KaTeX_Main-Regular.woff2", import.meta.url),
  new URL("katex/dist/fonts/KaTeX_Math-Italic.woff2", import.meta.url),
];

const italic = new URL(
  "katex/dist/fonts/KaTeX_Main-Italic.woff2",
  import.meta.url,
);

const preloadFont = (font: URL) =>
  preload(font.href, { as: "font", type: "font/woff2", crossOrigin: "" });

export const preloadFonts = () => fonts.forEach(preloadFont);

export const preloadItalic = () => preloadFont(italic);
