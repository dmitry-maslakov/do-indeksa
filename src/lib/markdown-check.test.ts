import { describe, expect, it } from "vitest";
import { markdownCheck } from "./markdown-check";

describe("markdown check", () => {
  const check = markdownCheck();

  it.each([
    ["x_1 i 2^3", 'markup or cyrillic letter in "x_1"'],
    ["za $x>0 onda", 'markup or cyrillic letter in "$x>0"'],
    ["5 \\cdot 3", 'markup or cyrillic letter in "\\cdot"'],
    ["**c)**Tekst", 'markup or cyrillic letter in "**c)**Tekst"'],
    ["lev\u0430 strana", 'markup or cyrillic letter in "lev\u0430"'],
    ["a<b i c>d", 'html "<b i c>"'],
  ])("rejects %j", async (source, reason) => {
    await expect(check([source], "eks-001")).rejects.toThrow(
      `eks-001: raw ${reason}`,
    );
  });

  it.each([
    "Broj je ____ .",
    "**b)** $x_1$",
    "Važi $$x^2>0$$ za $x<3$ i y < 3.",
  ])("accepts %j", async (source) => {
    await expect(check([source], "eks-001")).resolves.toBe(true);
  });
});
