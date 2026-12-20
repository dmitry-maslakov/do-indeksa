import { at, expect, test } from "./fixtures";

test.describe("a browser in Russian", () => {
  test.use({ locale: "ru-RU" });

  test("opens the Russian pages", async ({ page }) => {
    await page.goto(at("/bank"));
    await expect(page).toHaveURL(new RegExp(`/ru${at("/bank")}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Банк задач",
    );
  });

  test("keeps Serbian once it is picked", async ({ page }) => {
    await page.goto(at("/bank"));
    await page.getByRole("button", { name: "Язык" }).click();
    await page.getByRole("menuitemradio", { name: "Srpski" }).click();
    await expect(page).toHaveURL(new RegExp(`${at("/bank")}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Banka zadataka",
    );

    await page.goto(at("/theory"));
    await expect(page).toHaveURL(new RegExp(`^[^?]*//[^/]+${at("/theory")}$`));
  });

  test("leaves the Serbian only pages in Serbian", async ({ page }) => {
    await page.goto("/ftn");
    await expect(page).toHaveURL(/\/\/[^/]+\/ftn$/);
  });
});

test("a browser in Croatian opens the Serbian pages", async ({ browser }) => {
  const context = await browser.newContext({
    locale: "hr-HR",
    extraHTTPHeaders: { "accept-language": "hr-HR,hr;q=0.9,en;q=0.8" },
  });
  const page = await context.newPage();
  await page.goto(at("/bank"));
  await expect(page).toHaveURL(new RegExp(`//[^/]+${at("/bank")}$`));
  await context.close();
});

test("a Russian pick in a Serbian browser stays on later visits", async ({
  page,
}) => {
  await page.goto(at("/bank"));
  await page.getByRole("button", { name: "Jezik" }).click();
  await page.getByRole("menuitemradio", { name: "Русский" }).click();
  await expect(page).toHaveURL(new RegExp(`/ru${at("/bank")}$`));

  await page.goto(at("/theory"));
  await expect(page).toHaveURL(new RegExp(`/ru${at("/theory")}$`));
});
