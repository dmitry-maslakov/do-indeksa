import { describe, expect, it } from "vitest";
import { formulaText } from "./formula-text";

const { raw } = String;

describe("formulaText", () => {
  it.each([
    ["13", "13"],
    ["A(1,-1)", "A(1,-1)"],
    ["17, 21, 25", "17, 21, 25"],
    ["4^{x}-3\\cdot 2^{x}-4=0.", "4^x - 3·2^x - 4 = 0."],
    [raw`2^{2(x-1)}=4^{\frac{x-1}{x+4}}`, "2^(2(x-1)) = 4^((x-1)/(x+4))"],
    [raw`\frac12x-\dfrac{x^2}{3}`, "(1/2)x - x^2/3"],
    [raw`2\frac{1}{4}`, "2 1/4"],
    [raw`2\sqrt3+\sqrt[3]{x+1}`, "2√3 + ³√(x+1)"],
    [raw`5\sqrt[4]{x}+2=3\sqrt{x}`, "5·⁴√x + 2 = 3√x"],
    [raw`\frac{1}{3\sqrt[3]{5}}`, "1/(3·³√5)"],
    [raw`x\sqrt[3]{y}-(x+1)^2\sqrt[3]{x}`, "x·³√y - (x+1)^2·³√x"],
    [raw`\frac34\sqrt[3]{a}+\frac23\sqrt a`, "(3/4)·³√a + (2/3)√a"],
    [raw`\log_2\sqrt[3]{x}-\sin\sqrt[3]{x}`, "log_2 ³√x - sin ³√x"],
    [raw`\log_2 x\cdot\log_{\frac12}(x-1)`, "log_2 x·log_(1/2)(x-1)"],
    [raw`\log_3\dfrac{1}{x}\ge 0{,}5`, "log_3(1/x) ≥ 0,5"],
    [raw`\sin^2 2x+3\operatorname{tg}x`, "sin^2 2x + 3 tg x"],
    [raw`\left|\cos\alpha\right|<1`, "|cos α| < 1"],
    [raw`\angle ABC=60^\circ`, "∠ABC = 60°"],
    [raw`14\,\text{cm}`, "14 cm"],
    [raw`x\in\mathbb{R}\setminus\{0\}`, "x ∈ ℝ∖{0}"],
    [raw`\displaystyle\int_0^1 f'(x)\,dx`, "∫_0^1 f′(x) dx"],
    [raw`\lim_{x\to\infty}f(x)`, "lim_(x→∞) f(x)"],
    [raw`\begin{cases}2x+y=1,\\ x-y=5.\end{cases}`, "2x + y = 1, x - y = 5."],
  ])("writes %s as text", (latex, text) => {
    expect(formulaText(latex)).toBe(text);
  });

  it.each([
    raw`\overline{z}`,
    raw`z+\overline{z}`,
    raw`\overrightarrow{AB}`,
    raw`\vec a`,
    raw`\binom{5}{2}`,
    raw`\begin{vmatrix}1 & 2\\ 3 & 4\end{vmatrix}`,
    raw`f(x)=\begin{cases}x, & x>0\\ 0, & x\le 0\end{cases}`,
    raw`\sqrt[n]{x}`,
    raw`\unknown x`,
  ])("has no text for %s", (latex) => {
    expect(formulaText(latex)).toBeNull();
  });
});
