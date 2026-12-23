import type { Locator } from "@playwright/test";
import { at, expect, test } from "./fixtures";

const topic = "Eksponencijalne jednačine i nejednačine";

const href = async (link: Locator) => (await link.getAttribute("href")) ?? "";

test("reads a topic and walks through its methods", async ({
  page,
  errors,
}) => {
  await page.goto(at("/theory"));
  await expect(page).toHaveTitle(
    "Teorija za prijemni P1 iz matematike na FTN-u · Do indeksa",
  );
  await page.getByRole("main").getByRole("link", { name: topic }).click();

  await expect(page).toHaveURL(/\/theory\/exponential-equations$/);
  await expect(page).toHaveTitle(`${topic}: teorija · Do indeksa`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(topic);
  const picture = page.locator('main img[src^="/figures/"]').first();
  await expect(picture).toBeVisible();
  await expect(picture).toHaveAttribute("width", /^\d+$/);
  await expect(picture).toHaveAttribute("height", /^\d+$/);

  const panel = page.getByRole("complementary", { name: "Teorija" });
  const sections = panel.locator('a[href*="#"]');
  await expect(sections.first()).toHaveAttribute("aria-current", "page");
  const last = sections.last();
  await last.click();
  const hash = (await href(last)).replace(/^[^#]*/, "");
  await expect(page).toHaveURL(new RegExp(`${hash}$`));
  await expect(last).toHaveAttribute("aria-current", "page");
  await expect(sections.first()).not.toHaveAttribute("aria-current");

  await panel.getByRole("link", { name: "Metodi", exact: true }).click();
  await expect(page).toHaveURL(/\/methods\/[\w-]+$/);
  const methods = panel.locator('a[href*="/methods/"]:not([data-active])');
  await expect(methods.first()).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByText("Česta greška").filter({ visible: true }),
  ).toBeVisible();

  const second = methods.nth(1);
  await second.click();
  await expect(page).toHaveURL(new RegExp(`${await href(second)}$`));
  await expect(second).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByText("Kad u jednačini vidiš").filter({ visible: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("lists the methods as cards on a phone", { tag: "@mobile" }, async ({
  page,
  errors,
}) => {
  await page.goto(at("/theory/exponential-equations"));
  await expect(page.getByRole("complementary")).toBeHidden();
  await page.getByRole("link", { name: /^Metodi · \d+$/ }).click();

  await expect(page).toHaveURL(/\/theory\/exponential-equations\/methods$/);
  await page.getByRole("main").getByRole("listitem").first().click();
  await expect(page).toHaveURL(/\/methods\/[\w-]+$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "Metodi", exact: true }).click();
  await expect(page).toHaveURL(/\/theory\/exponential-equations\/methods$/);
  expect(errors).toEqual([]);
});
