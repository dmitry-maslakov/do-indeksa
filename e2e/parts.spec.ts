import type { Locator, Page } from "@playwright/test";
import { at, expect, test } from "./fixtures";

test.skip(
  process.env.CONTENT_DIR === "bank",
  "the frames are checked on the public sample tasks",
);

const boxes = (page: Page) => page.locator("[data-field]");

const symbols = (box: Locator) => box.locator(".katex-mathml");

const letters = (box: Locator) => box.locator("b");

test("an interval answer is asked as x ∈", { tag: "@responsive" }, async ({
  page,
}) => {
  await page.goto(at("/bank/eks-003"));
  const box = boxes(page).first();
  await expect(symbols(box)).toHaveText(["x", "∈"]);
});

test("a list of roots sits between braces", { tag: "@responsive" }, async ({
  page,
}) => {
  await page.goto(at("/bank/log-001"));
  await expect(symbols(boxes(page).first())).toHaveText(["x", "∈{", "}"]);
});

test("a single root and a root list of one task are framed by their own kind", {
  tag: "@responsive",
}, async ({ page }) => {
  await page.goto(at("/bank/trig-001"));
  const [roots, root] = await boxes(page).all();
  await expect(symbols(roots as Locator)).toHaveText(["x", "∈{", "}"]);
  await expect(symbols(root as Locator)).toHaveText(["x", "="]);
});

test("Serbian part letters are shown as they are written", {
  tag: "@responsive",
}, async ({ page }) => {
  await page.goto(at("/bank/komb-002"));
  await expect(page.locator("math-field")).toHaveCount(3);
  await expect(letters(boxes(page))).toHaveText(["a)", "b)", "v)"]);
  await page.goto(at("/bank/vek-002"));
  await expect(letters(boxes(page))).toHaveText(["a)", "b)", "v)"]);
  await expect(symbols(boxes(page).nth(2))).toHaveText(["T", "="]);
});

test("the unit stays after the field", { tag: "@responsive" }, async ({
  page,
}) => {
  await page.goto(at("/bank/plan-001"));
  await expect(symbols(boxes(page).first())).toHaveText(["P", "=", "cm2"]);
  await expect(symbols(boxes(page).last())).toHaveText(["r", "=", "cm"]);
});

test("a part without a letter in a test is framed in its field", async ({
  page,
}) => {
  await page.goto(at("/variants/ftn-p1-2025"));
  const rail = page.getByRole("complementary", { name: "Zadaci" });
  await rail.getByRole("button", { name: /Logaritmi/ }).click();
  await expect(symbols(boxes(page).first())).toHaveText(["x", "∈{", "}"]);
  await rail.getByRole("button", { name: /Kombinatorika/ }).click();
  await expect(page.locator("label b")).toHaveText(["a)", "b)", "v)"]);
});

test("a field is named by the letter and the caption of its part", async ({
  page,
}) => {
  await page.goto(at("/bank/komb-002"));
  for (const name of [/^a\)/, /^b\)/, /^v\)/])
    await expect(page.getByRole("textbox", { name })).toHaveCount(1);
  await page.goto(at("/bank/vek-002"));
  await expect(page.getByRole("textbox", { name: /^a\).*BAC/ })).toHaveCount(1);
  await expect(
    page.getByRole("group", { name: /^d\) od najmanjeg do najvećeg/ }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("radiogroup", { name: /^g\) Da li je trougao/ }),
  ).toHaveCount(1);
  await page.goto(at("/bank/eks-001"));
  await expect(page.getByRole("textbox", { name: "Tvoj odgovor" })).toHaveCount(
    1,
  );
});

test("a field in a test is named by the letter of its part", async ({
  page,
}) => {
  await page.goto(at("/variants/ftn-p1-2025"));
  await page
    .getByRole("complementary", { name: "Zadaci" })
    .getByRole("button", { name: /Kombinatorika/ })
    .click();
  await expect(page.getByRole("textbox", { name: /^a\)/ })).toHaveCount(1);
});
