import type { Locator, Page } from "@playwright/test";
import { at, expect, hydrated, test } from "./fixtures";

const formula = "$4^{x}-3\\cdot 2^{x}-4=0.$";

const statement = (page: Page) =>
  page.locator("main article .math-text").first();

const select = (content: Locator, from = "", to = "") =>
  content.evaluate(
    (root, [from, to]) => {
      const range = document.createRange();
      range.selectNodeContents(root);
      const start = from && root.querySelector(from);
      const end = to && [...root.querySelectorAll(to)].at(-1);
      if (start) range.setStart(start, 0);
      if (end) range.setEnd(end, 0);
      const selection = getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    },
    [from, to],
  );

async function copy(page: Page) {
  const listener = await page.evaluateHandle(() => ({
    copied: new Promise<{ text?: string; html?: string }>((resolve) =>
      addEventListener(
        "copy",
        ({ clipboardData }) =>
          resolve({
            text: clipboardData?.getData("text/plain"),
            html: clipboardData?.getData("text/html"),
          }),
        { once: true },
      ),
    ),
  }));
  await page.keyboard.press("ControlOrMeta+c");
  return listener.evaluate(({ copied }) => copied);
}

test("a copied statement keeps its formula as LaTeX", async ({
  page,
  errors,
}) => {
  await page.goto(at("/bank/eks-001"));
  await hydrated(page);
  await select(statement(page));
  const { text, html } = await copy(page);
  expect(text).toMatch(/^Rešiti jednačinu\S*\n/);
  expect(text?.trim().endsWith(formula)).toBe(true);
  expect(html).toContain("<math");
  expect(errors).toEqual([]);
});

test("a selection that ends inside a formula copies all of it", async ({
  page,
}) => {
  await page.goto(at("/bank/eks-001"));
  await hydrated(page);
  await select(statement(page), ".katex-html [data-text]");
  expect((await copy(page)).text?.trim()).toBe(formula);
  await select(statement(page), "", ".katex-html [data-text]");
  expect((await copy(page)).text?.trim().endsWith(formula)).toBe(true);
});

test("a triple click next to a formula does not copy the formula", async ({
  page,
}) => {
  await page.goto(at("/bank/eks-001"));
  await hydrated(page);
  await statement(page).locator("p").first().click({ clickCount: 3 });
  const selected = await page.evaluate(() => getSelection()?.toString());
  expect(selected?.trim()).toMatch(/^Rešiti jednačinu\S*$/);
  expect((await copy(page)).text).toBe("");
});

test("a copied page has no closed help blocks", async ({ page }) => {
  await page.goto(at("/bank/eks-001"));
  await hydrated(page);
  const main = page.locator("main");
  const closed = main.locator("section[hidden]", { hasText: "odbacujemo" });
  await expect(closed).toHaveCount(1);
  await select(main);
  const { html } = await copy(page);
  expect(html).toContain("Rešiti jednačinu");
  expect(html).not.toContain("odbacujemo");
  expect(html).not.toContain("<section hidden");
});

test("a formula of a theory page is copied as LaTeX", async ({ page }) => {
  await page.goto(at("/theory/exponential-equations"));
  await hydrated(page);
  const paragraph = page
    .locator(".theory p")
    .filter({ has: page.locator("[data-tex]") })
    .first();
  const tex = await paragraph
    .locator("[data-tex]")
    .first()
    .getAttribute("data-tex");
  await select(paragraph);
  expect((await copy(page)).text).toContain(`$${tex}$`);
});

test("the browser copies a text without formulas", async ({ page }) => {
  await page.goto("/privacy");
  await hydrated(page);
  await select(page.getByRole("heading", { level: 1 }));
  expect((await copy(page)).text).toBe("");
});
