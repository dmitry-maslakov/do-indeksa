import { expect, type Locator, type Page } from "@playwright/test";

export const chip = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name });

export const hints = /^Nagoveštaj/;

export const status = (page: Page) => page.locator("form > [role=status]");

export const fields = (page: Page) => page.locator("math-field");

export const box = (field: Locator) => field.locator("..");

export const sent = (page: Page, part = 0) =>
  page.locator("input[name=answer]").nth(part);

export const check = (page: Page) => chip(page, "Proveri").click();

export async function enter(page: Page, box: Locator, text: string) {
  await expect(async () => {
    await box.click();
    await expect(box).toBeFocused({ timeout: 500 });
  }).toPass();
  await page.keyboard.type(text);
}

export const paste = (box: Locator, text: string) =>
  box.evaluate((el, text) => {
    const data = new DataTransfer();
    data.setData("text/plain", text);
    el.shadowRoot?.querySelector(".ML__keyboard-sink")?.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: data,
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    );
  }, text);

export async function expectLocked(page: Page) {
  await expect(chip(page, "Proveri")).toBeHidden();
  await expect(page.getByRole("link", { name: "Preskoči" })).toBeHidden();
  await expect(
    page.getByRole("link", { name: "Sledeći zadatak" }),
  ).toBeVisible();
}
