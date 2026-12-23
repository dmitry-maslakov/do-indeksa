import type { Page } from "@playwright/test";
import { check, enter, paste, sent } from "./answer-field";
import { at, expect, mathReady, test } from "./fixtures";

test.skip(
  process.env.CONTENT_DIR === "bank",
  "the sequence part is checked on the public sample tasks",
);

const position = (page: Page, number: number) =>
  page.locator(`math-field[aria-label="Mesto ${number}"]`);

const list = (page: Page) =>
  page.locator("fieldset", { has: position(page, 1) });

test.beforeEach(async ({ page }) => {
  await page.goto(at("/bank/vek-002"));
  await mathReady(page);
});

test("an ordered list has a numbered box for each place and is checked by position", async ({
  page,
}) => {
  await expect(list(page).locator("math-field")).toHaveCount(3);
  await expect(list(page).getByText(/^[123]$/)).toHaveText(["1", "2", "3"]);
  await expect(page.getByRole("button", { name: "još jedno" })).toHaveCount(0);

  await enter(page, position(page, 1), "3;");
  await expect(position(page, 2)).toBeFocused();
  await page.keyboard.type("2;1");
  await expect(sent(page, 4)).toHaveValue("3;2;1");
  await check(page);
  await expect(page.getByText("Nije tačno", { exact: true })).toBeVisible();
  await expect(position(page, 1)).toHaveJSProperty("readOnly", false);

  await paste(position(page, 1), "\\sqrt{6}; \\frac{3\\sqrt{3}}{2}; 3");
  await expect(sent(page, 4)).toHaveValue("\\sqrt{6};\\frac{3\\sqrt{3}}{2};3");
  await check(page);
  await expect(page.getByText("Popuni sve delove.")).toBeVisible();
  await expect(position(page, 1)).toHaveJSProperty("readOnly", true);
});

test("an empty place is named before the order is checked", async ({
  page,
}) => {
  await enter(page, position(page, 2), "3");
  await check(page);
  await expect(
    page.getByText("Jedno mesto je prazno — popuni sva mesta redom."),
  ).toBeVisible();
});
