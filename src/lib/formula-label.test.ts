import { describe, expect, it } from "vitest";
import { formulaLabel } from "./formula-label";

const { raw } = String;

describe("formulaLabel", () => {
  it.each([
    [raw`\dfrac{1}{2}\,5^{x}`, "1/2 5^x"],
    [raw`2\frac14`, "2 1/4"],
    [raw`\frac{1+\frac{1}{x}}{2}`, "(1+1/x)/2"],
    [raw`\frac{a}{3}\sqrt2`, "a/3 √2"],
    [raw`\frac12(x+1)`, "1/2 (x+1)"],
    [raw`x^2y`, "x^2 y"],
    [raw`x^{2y}`, "x^(2y)"],
    [raw`\left(x+1\right)^2`, "(x+1)^2"],
    [raw`f''(x)`, "f′′(x)"],
    [raw`5\sqrt2`, "5√2"],
    [raw`\sqrt[3]{x+1}`, "√[3](x+1)"],
    [raw`x_1^2`, "x_1^2"],
    [raw`\log_2 x`, "log_2 x"],
    [raw`\sin^2 2x`, "sin^2 2x"],
    [raw`\lim_{x\to 0}x`, "lim_(x→0)x"],
    [raw`\displaystyle\int_0^1 x\,dx`, "∫_0^1 x dx"],
    [raw`15^\circ`, "15°"],
    [raw`z+\overline{z}`, "z+z‾"],
    [raw`\overline{z+1}`, "(z+1)‾"],
    [raw`\vec a`, "a⃗"],
    [raw`\begin{cases}x+y=1\\ x-y=5\end{cases}`, "{x+y=1; x−y=5"],
    [raw`\begin{vmatrix}1&2\\3&4\end{vmatrix}`, "∣1 2; 3 4∣"],
    [raw`\binom{5}{2}`, "(5; 2)"],
    [raw`a\quad b\!c`, "a bc"],
    [raw`14\,\text{cm}`, "14 cm"],
  ])("writes %s on one line", (tex, label) => {
    expect(formulaLabel(tex)).toBe(label);
  });
});
