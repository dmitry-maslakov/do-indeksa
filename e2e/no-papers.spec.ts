import {
  allAdmissions,
  allExams,
  allFaculties,
  allTests,
  allVariants,
} from "content-collections";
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
const tests = own.filter(
  (v) => v.kind === "curated" || (v.kind === "weekly" && v.released),
);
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

test("the exam page states what an answer costs", async ({ page }) => {
  const [ours] = allTests.filter(({ id }) => exam?.tests.includes(id));
  const { wrong, blank = 0 } = ours?.penalty ?? {};
  const share = wrong && "share" in wrong ? wrong.share : undefined;
  test.skip(!exam?.about || !share, "the exam has no page or no such penalty");
  for (const [prefix, locale, dontKnow] of [
    ["", "sr-Latn", "Ne znam"],
    ["/ru", "ru", "Не знаю"],
    ["/en", "en", "I don't know"],
  ] as const) {
    await page.goto(`${prefix}${path}/about`);
    const rule = page
      .getByRole("main")
      .getByRole("listitem")
      .filter({ hasText: /\d\s?%/ });
    await expect(rule).toContainText(dontKnow);
    await expect(rule).toContainText(
      new RegExp(`\\b${Math.round((share ?? 0) * 100)}\\s?%`),
    );
    await expect(rule).toContainText(` ${blank.toLocaleString(locale)} `);
  }
});

test("the legend explains a test with a penalty", async ({ page }) => {
  const [ours] = allTests.filter(({ id }) => exam?.tests.includes(id));
  test.skip(!ours?.penalty, "the tests have no penalty");
  await page.goto(`${path}/variants`);
  const main = page.getByRole("main");
  for (const name of ["tačno", "netačno", "ne znam", "bez odgovora"])
    await expect(main.getByText(name, { exact: true })).toBeVisible();
  await expect(main.getByText("delimično", { exact: true })).toHaveCount(0);
});

test("a test names its points as the faculty does", async ({ page }) => {
  const [ours] = tests;
  const scaled = allAdmissions.some(
    (a) => a.faculty === exam?.faculty && a.scoring.exam.factor,
  );
  test.skip(!ours || !scaled, "test points are admission points");
  const main = page.getByRole("main");
  await page.goto(`${path}/variants`);
  await expect(main.getByText("Poeni", { exact: true })).toBeVisible();
  await page.goto(`${path}/variants/${ours?.id}/solutions`);
  await expect(main.getByRole("article").first()).toContainText(/\d poena/);
  await page.goto(`${path}/variants/${ours?.id}`);
  await expect(main).toContainText(/Zadatak 1 · \d poena · /);
  await expect(page.getByRole("radio", { name: "Ne znam" })).toContainText(
    "0 poena",
  );
  await page.getByRole("button", { name: /^Završi( test)?$/ }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText(/svaki nosi −\S+ poena?\./);
  await dialog.getByRole("button", { name: "Završi test" }).click();
  await expect(main).toContainText(/od \d+ poena/);
  await page.getByText("Kako bodujemo?").click();
  await expect(main).toContainText("donosi sve poene zadatka");
});

test("the home page links our tests and the exam page", async ({ page }) => {
  test.skip(tests.length === 0 || !exam?.about, "nothing to link");
  await page.goto(path);
  const card = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Probni testovi" }) });
  for (const { id } of tests.slice(0, 8))
    await expect(
      card.locator(`a[href="${path}/variants/${id}"]`),
    ).toBeVisible();
  await expect(card.getByRole("link", { name: "O ispitu" })).toHaveAttribute(
    "href",
    `${path}/about`,
  );
  await expect(card.getByRole("link", { name: "Svi testovi" })).toHaveAttribute(
    "href",
    `${path}/variants`,
  );
});

test("the bank has no source filter", async ({ page }) => {
  await page.goto(`${path}/bank`);
  await expect(page.getByLabel("Tema").first()).toBeAttached();
  await expect(page.getByLabel("Izvor")).toHaveCount(0);
});

test("the exam page has no archive and links the official one", async ({
  page,
}) => {
  test.skip(!exam?.about, "the exam has no page");
  await page.goto(`${path}/about`);
  const archive = page.locator("#arhiva");
  await expect(archive.getByRole("listitem")).toHaveCount(0);
  const hrefs = await archive
    .getByRole("link")
    .evaluateAll((links) => links.map((a) => a.getAttribute("href")));
  expect(hrefs).toEqual([
    exam?.about?.papers.url,
    ...(tests.length > 0 ? [`${path}/variants`] : []),
  ]);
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
