import { allExams, allFaculties, allVariants } from "content-collections";
import { sortBy } from "es-toolkit";
import { expect, test } from "./fixtures";

const variantsOf = (tests: string[]) =>
  allVariants.filter((v) => tests.includes(v.test));

const exam = sortBy(
  allExams.filter((e) => e.open),
  ["order"],
).find(({ tests }) => variantsOf(tests).every((v) => v.kind !== "official"));
const path = exam?.path ?? "";
const own = variantsOf(exam?.tests ?? []);
const foreign = allVariants.filter((v) => !own.includes(v));
const { short = "" } = allFaculties.find((f) => f.id === exam?.faculty) ?? {};

test.skip(!exam, "every open exam has past papers");

test("an exam without past papers has complete pages", {
  tag: "@responsive",
}, async ({ page, errors }) => {
  for (const href of [
    `/${exam?.faculty}`,
    path,
    `${path}/bank`,
    `${path}/variants`,
    `${path}/variants?tab=history`,
    `${path}/theory`,
    `${path}/stats`,
    ...(exam?.about ? [`${path}/about`, `/en${path}/about`] : []),
  ]) {
    const res = await page.goto(href);
    expect(res?.status(), href).toBe(200);
    const main = page.getByRole("main");
    await expect(main, href).toBeVisible();
    await expect(main, href).not.toContainText(/undefined|NaN|null/);
    const links = await page
      .locator('main a[href*="/variants/"]')
      .evaluateAll((found) => found.map((a) => a.getAttribute("href") ?? ""));
    for (const link of links)
      expect(
        own.some((v) => link.split("/").includes(v.id)),
        `${href} links ${link}`,
      ).toBe(true);
  }
  expect(errors).toEqual([]);
});

test("the pages of an exam name its faculty", async ({ page }) => {
  for (const href of ["", "/bank", "/variants", "/theory"]) {
    await page.goto(`${path}${href}`);
    await expect(page, href).toHaveTitle(new RegExp(`\\b${short}\\b`));
    await expect(page.getByRole("contentinfo"), href).toContainText(
      `${short}-a`,
    );
  }
});

test("the tests page starts with our tests", async ({ page }) => {
  await page.goto(`${path}/variants`);
  const tabs = page.getByRole("navigation", { name: "Probni testovi" });
  await expect(tabs.getByRole("link", { name: "Istorija" })).toBeVisible();
  await expect(tabs.getByText("Prijemni ispiti")).toHaveCount(0);
  const ours = own.find((v) => v.kind === "curated");
  if (ours)
    await expect(
      page.getByRole("listitem").getByRole("link", { name: ours.title }),
    ).toHaveAttribute("href", `${path}/variants/${ours.id}`);
});

test("the exam page has no archive and links the official one", async ({
  page,
}) => {
  test.skip(!exam?.about, "the exam has no page");
  await page.goto(`${path}/about`);
  const archive = page.locator("#arhiva");
  await expect(archive.getByRole("listitem")).toHaveCount(0);
  await expect(archive.getByRole("link")).toHaveAttribute(
    "href",
    exam?.about?.papers.url ?? "",
  );
});

test("a variant opens only in the exam of its test", async ({ request }) => {
  const sitemap = await (await request.get("/sitemap/0.xml")).text();
  for (const { id } of foreign.slice(0, 3)) {
    for (const href of [
      `${path}/variants/${id}`,
      `${path}/variants/${id}/solutions`,
    ]) {
      expect((await request.get(href)).status(), href).toBe(404);
      expect(sitemap).not.toContain(`${href}<`);
    }
  }
});
