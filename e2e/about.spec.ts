import { allPrograms } from "content-collections";
import { expect, test } from "./fixtures";

const about = "/ftn/p1/about";

const compact = (text: string | null) =>
  (text ?? "").replace(/\s+/g, " ").replace(/ ?· ?/g, "·").trim();

test("describes the exam with the faculty's numbers", async ({ page }) => {
  await page.goto("/ftn");
  const groupHead = page.locator("#h-p1").locator("..");
  const composition = compact(
    await groupHead.locator("p").first().textContent(),
  );
  const programs = allPrograms.filter((p) =>
    [p.exam, ...p.otherExams].includes("ftn-p1"),
  ).length;
  await expect(
    groupHead.getByRole("link", { name: /^O prijemnom/ }),
  ).toHaveAttribute("href", about);

  const res = await page.goto(about);
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(
    page.getByRole("main").locator('a[href^="/ftn"]:not([href^="/ftn/"])'),
  ).toHaveCount(3);
  const head = compact(
    await page.getByRole("main").locator("header").textContent(),
  );
  expect(head).toContain(composition);
  const tasks = Number(/\d+/.exec(composition)?.[0]);
  await expect(page.locator("#topics ol > li")).toHaveCount(tasks);
  await expect(page.locator("#programs ul > li")).toHaveCount(programs);
  await expect(page.locator("#programs")).toContainText(String(programs));
  for (const id of ["topics", "archive", "programs"])
    await expect(
      page
        .getByRole("navigation", { name: "Na ovoj stranici" })
        .locator(`a[href="#${id}"]`),
    ).toHaveCount(1);
});

test("opens a task of the latest paper and its solution", async ({ page }) => {
  await page.goto(about);
  const task = page.locator("#topics details").first();
  await task.locator("summary").click();
  const link = task.getByRole("link", { name: /rešenje/ });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/ftn\/p1\/bank\/[\w-]+$/);
  await expect(page.getByRole("main")).toBeVisible();
});

test("links every past paper to its solutions and a timed sitting", async ({
  page,
  request,
}) => {
  await page.goto(about);
  const papers = page.locator("#archive ul > li");
  await expect(page.locator("#archive")).toContainText(
    `${await papers.count()} prijemn`,
  );
  for (const link of await papers.first().getByRole("link").all()) {
    const href = (await link.getAttribute("href")) ?? "";
    if (!href.startsWith("/")) continue;
    expect(href).toMatch(/^\/ftn\/p1\/variants\//);
    expect((await request.get(href)).status(), href).toBe(200);
  }
});

test("links the exam page from the exam home", async ({ page }) => {
  await page.goto("/ftn/p1");
  await page.locator(`a[href="${about}"]`).click();
  await expect(page).toHaveURL(about);
});

test("translates the chrome and keeps other locales out of search", async ({
  page,
}) => {
  const res = await page.goto(`/ru${about}`);
  expect(res?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("lang", "ru");
  await expect(
    page.getByRole("navigation", { name: "На этой странице" }),
  ).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex",
  );
});
