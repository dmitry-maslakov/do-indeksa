import { allExams, allTasks, allTopics } from "content-collections";
import { sortBy } from "es-toolkit";
import ru from "../messages/ru.json";
import sr from "../messages/sr-Latn.json";
import { expect, hydrated, overflow, test } from "./fixtures";

const open = sortBy(
  allExams.filter((e) => e.open),
  ["order"],
);
const faculties = new Set(open.map((e) => e.faculty));
const examButtons = (page: import("@playwright/test").Page) =>
  page
    .getByRole("main")
    .getByRole("link")
    .filter({ has: page.locator("[aria-hidden]") });

test("shows the landing to a new visitor", async ({ page }) => {
  const res = await page.goto("/");
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(examButtons(page)).toHaveCount(open.length);
  await expect(examButtons(page).first()).toHaveAttribute("href", "/ftn/p1");
  await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("link")).toHaveCount(
    open.length + faculties.size,
  );
  await expect(page.getByRole("banner").getByRole("navigation")).toHaveCount(0);
});

test("announces the planned exams without a link", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");
  const mark = page.getByText(sr.Landing.planned, { exact: true });
  const planned = allExams.filter((e) => e.planned);
  await expect(mark).toHaveCount(planned.length);
  await expect(main.getByRole("link").filter({ has: mark })).toHaveCount(0);
});

test("keeps the years of an exam button on one line", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 844 });
  for (const path of ["/", "/ru", "/en"]) {
    await page.goto(path);
    const years = examButtons(page)
      .first()
      .getByText(/\d{4}–\d{4}/);
    const lines = await years.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return new Set([...range.getClientRects()].map((r) => r.top)).size;
    });
    expect(lines, path).toBe(1);
  }
});

test("fits several exams with long names in their buttons", async ({
  page,
}) => {
  const name =
    "Mathematics with an aptitude test for environmental protection/occupational safety, invented to be longer than any real exam name";
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of ["/", "/ru", "/en"]) {
      await page.goto(path);
      await hydrated(page);
      await examButtons(page)
        .first()
        .evaluate((button, name) => {
          const copy = button.cloneNode(true) as Element;
          const title = copy.children[1]?.firstElementChild;
          if (title) title.textContent = name;
          button.after(copy, button.cloneNode(true));
        }, name);
      const buttons = await examButtons(page).evaluateAll((all) =>
        all.map((button) => {
          const box = button.getBoundingClientRect();
          const holds = (el: Element) => {
            const r = el.getBoundingClientRect();
            return (
              Math.round(r.left) >= Math.round(box.left) &&
              Math.round(r.right) <= Math.round(box.right) &&
              Math.round(r.top) >= Math.round(box.top) &&
              Math.round(r.bottom) <= Math.round(box.bottom)
            );
          };
          const place = document.createRange();
          place.selectNodeContents(
            button.children[1]?.lastElementChild ?? button,
          );
          return {
            fits: box.left >= 0 && box.right <= innerWidth,
            holds: [...button.querySelectorAll("*")].every(holds),
            placeLines: new Set(
              [...place.getClientRects()].map((r) => Math.round(r.top)),
            ).size,
          };
        }),
      );
      expect(buttons, `${path} ${width}px`).toHaveLength(open.length + 2);
      for (const button of buttons) {
        expect(button, `${path} ${width}px`).toMatchObject({
          fits: true,
          holds: true,
        });
        if (width > 768) expect(button.placeLines, path).toBe(1);
      }
    }
  }
});

test("leads the exam button into its exam", async ({ page }) => {
  await page.goto("/");
  await examButtons(page).first().click();
  await expect(page).toHaveURL(/\/ftn\/p1$/);
  await expect(page.getByRole("heading", { name: "Mapa tema" })).toBeVisible();
});

test("leads to the faculty page by programme", async ({ page }) => {
  await page.goto("/");
  for (const faculty of faculties)
    await expect(
      page.getByRole("main").locator(`a[href="/${faculty}"]`),
    ).toBeVisible();
  await page.goto("/ru");
  await page.getByRole("main").getByRole("link").nth(open.length).click();
  await expect(page).toHaveURL(/^[^?]*\/\/[^/]+\/ftn$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("spans the same years as the exam page", async ({ page }) => {
  await page.goto("/");
  const button = examButtons(page).first();
  const href = await button.getAttribute("href");
  const [, first = "", last = ""] =
    /(\d{4})–(\d{4})/.exec(await button.innerText()) ?? [];
  expect(first).not.toBe("");
  await page.goto(`${href}/about`);
  const years = page.locator("#archive ul > li");
  await expect(page.locator("#archive")).toContainText(`${last}–${first}`);
  await expect(years.first()).toContainText(last);
  await expect(years.last()).toContainText(first);
});

test("deals the sample tasks of the exam as a deck", async ({ page }) => {
  const tasks = (open[0]?.sampleTasks ?? []).map((id) =>
    allTasks.find((t) => t._meta.path === id),
  );
  test.skip(tasks.length === 0, "the first open exam has no sample tasks");
  await page.goto("/");
  const cards = page.getByRole("main").locator("article:not([aria-hidden])");
  await expect(cards).toHaveCount(tasks.length);
  for (const [i, task] of tasks.entries()) {
    const topic = allTopics.find((t) => t.id === task?.topic);
    await expect(cards.nth(i).locator(".math-text")).toHaveText(/\S/);
    await expect(cards.nth(i)).toContainText(topic?.name["sr-Latn"] ?? "");
  }
});

test("plays the samples once each time they come into view", async ({
  page,
}) => {
  await page.goto("/");
  const main = page.getByRole("main");
  const suggestion = main.locator("article[aria-hidden]");
  const scroll = (top: number) =>
    page.evaluate((y) => window.scrollTo(0, y), top);
  await expect(suggestion).toHaveCSS("opacity", "0");
  await suggestion.scrollIntoViewIfNeeded();
  await expect(suggestion).toHaveCSS("opacity", "1", { timeout: 10_000 });
  const playing = () =>
    suggestion.evaluate((el) =>
      el.parentElement
        ?.getAnimations({ subtree: true })
        .some((a) => a.playState !== "finished"),
    );
  await expect.poll(playing).toBe(false);
  const bottom = await suggestion.evaluate(
    (el) => el.getBoundingClientRect().bottom + scrollY,
  );
  await scroll(bottom - 60);
  await suggestion.scrollIntoViewIfNeeded();
  expect(await playing()).toBe(false);
  await scroll(0);
  await expect(suggestion).toHaveCSS("opacity", "0");
  await suggestion.scrollIntoViewIfNeeded();
  await expect(suggestion).toHaveCSS("opacity", "1", { timeout: 10_000 });
});

test("deals the sample tasks only once a card is on screen", async ({
  page,
}) => {
  test.skip(!open[0]?.sampleTasks, "the first open exam has no sample tasks");
  await page.goto("/");
  const deck = page
    .getByRole("main")
    .locator("article:not([aria-hidden])")
    .first()
    .locator("..");
  await deck.evaluate((el) =>
    window.scrollTo(
      0,
      el.getBoundingClientRect().top + scrollY - innerHeight + 12,
    ),
  );
  await page.waitForTimeout(1000);
  const states = () =>
    deck.evaluate((el) => [
      ...new Set(el.getAnimations({ subtree: true }).map((a) => a.playState)),
    ]);
  expect(await states()).toEqual(["paused"]);
  await deck.scrollIntoViewIfNeeded();
  await expect.poll(states).not.toContain("paused");
});

test("leaves the last sample task on the table", async ({ page }) => {
  test.skip(!open[0]?.sampleTasks, "the first open exam has no sample tasks");
  await page.goto("/");
  const cards = page.getByRole("main").locator("article:not([aria-hidden])");
  await cards.last().scrollIntoViewIfNeeded();
  await expect(cards.first()).toHaveCSS("opacity", "1");
  await expect(cards.last()).toHaveCSS("opacity", "1", { timeout: 10_000 });
  await expect(cards.first()).toHaveCSS("opacity", "0");
});

test("shows one still task when motion is reduced", async ({ page }) => {
  test.skip(!open[0]?.sampleTasks, "the first open exam has no sample tasks");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const cards = page.getByRole("main").locator("article:not([aria-hidden])");
  await cards.first().scrollIntoViewIfNeeded();
  await expect(cards.first()).toBeVisible();
  await expect(cards.first()).toHaveCSS("opacity", "1");
  await expect(cards.nth(1)).toBeHidden();
});

test("shows no action inside the samples", async ({ page }) => {
  for (const [path, home] of [
    ["/", sr.Home],
    ["/ru", ru.Home],
  ] as const) {
    await page.goto(path);
    const main = page.getByRole("main");
    await expect(main).toContainText(home.weekly);
    await expect(main).not.toContainText(home.continueTopic);
    await expect(main).not.toContainText(home.startWeekly);
  }
});

test("keeps the landing after its links are prefetched", async ({ page }) => {
  await page.goto("/");
  await examButtons(page).first().hover();
  await page.waitForLoadState("networkidle");
  const res = await page.request.get("/", { maxRedirects: 0 });
  expect(res.status()).toBe(200);
  await page.reload();
  await expect(examButtons(page)).toHaveCount(open.length);
});

test("serves the landing whole from the cache", async ({ request }) => {
  for (const path of ["/", "/ru"]) {
    const headers = (await request.get(path, { maxRedirects: 0 })).headers();
    expect(headers["x-nextjs-postponed"], path).toBeUndefined();
    expect(headers["cache-control"], path).toContain("s-maxage");
  }
});

test("describes the landing for search", async ({ page }) => {
  await page.goto("/");
  const place = (await examButtons(page).first().innerText())
    .split("\n")
    .find((line) => line.includes(" · "));
  const [faculty] = place?.split(" · ") ?? [];
  await expect(page).toHaveTitle(
    `Do indeksa — prijemni iz matematike${faculties.size === 1 ? ` za ${faculty}` : ""}`,
  );
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://doindeksa.rs",
  );
  for (const [lang, href] of [
    ["sr-Latn", "https://doindeksa.rs"],
    ["ru", "https://doindeksa.rs/ru"],
    ["en", "https://doindeksa.rs/en"],
  ] as const)
    await expect(page.locator(`link[hreflang="${lang}"]`)).toHaveAttribute(
      "href",
      href,
    );
  const ld = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').textContent()) ??
      "",
  );
  expect(
    ld["@graph"].map((node: { "@type": string }) => node["@type"]),
  ).toEqual(["WebSite", "EducationalOrganization"]);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    /\S/,
  );
});

test("fits a phone", { tag: "@mobile" }, async ({ page, errors }) => {
  for (const path of ["/", "/ru", "/en"]) {
    await page.goto(path);
    await expect(examButtons(page).first()).toBeVisible();
    for (const width of [390, 375, 360]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await overflow(page), `${path} ${width}px`).toBe(0);
    }
  }
  expect(errors).toEqual([]);
});
