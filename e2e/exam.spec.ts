import type { Locator, Page, Request } from "@playwright/test";
import type { Client } from "pg";
import type { TestDraft } from "../src/db/test-draft";
import { secondMs } from "../src/lib/dates";
import {
  answer,
  at,
  expect,
  finish,
  guestProfileId,
  guestToken,
  hydrated,
  scrollToEnd,
  test,
} from "./fixtures";

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("the element has no box");
  return { top: box.y, bottom: box.y + box.height };
}

test("the test rail tracks answers and hides the time", async ({ page }) => {
  await page.goto(at("/variants/ftn-p1-2025"));
  const rail = page.getByRole("complementary", { name: "Zadaci" });
  await expect(rail.getByText("Prijemni 2025")).toBeVisible();
  await answer(page, "2");
  await expect(rail.getByText("Odgovoreno 1 od 10")).toBeVisible();
  await expect(rail.getByRole("button", { name: /^odgovoren/ })).toHaveCount(1);
  await rail.getByRole("button", { name: /Logaritmi/ }).click();
  await expect(
    page.getByText("Zadatak 3 · 6 bodova · Logaritmi"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Prethodni" }).click();
  await expect(rail.getByRole("button", { name: /Kvadratna/ })).toHaveAttribute(
    "aria-current",
    "step",
  );
  await rail.getByRole("button", { name: "Sakrij" }).click();
  await expect(page.getByRole("timer")).toBeHidden();
  await rail.getByRole("button", { name: "Prikaži" }).click();
  await expect(page.getByRole("timer")).toBeVisible();
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("the solutions of an exam are in its HTML", async ({ page }) => {
    await page.goto(at("/variants/ftn-p1-2025/solutions"));
    const solutions = page
      .locator("main section", {
        has: page.getByRole("heading", { name: "Rešenje", exact: true }),
      })
      .locator(".math-text");
    await expect(solutions).toHaveCount(10);
    for (const solution of await solutions.all())
      await expect(solution).not.toBeEmpty();
  });
});

test("the catalog leads to the solutions of an exam and they lead to the test", async ({
  page,
}) => {
  await page.goto(at("/variants"));
  await page
    .getByRole("listitem")
    .filter({ hasText: "2025" })
    .getByRole("link", { name: "Rešenja" })
    .click();
  await expect(page).toHaveURL(/\/variants\/ftn-p1-2025\/solutions$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "FTN P1 prijemni 2025: zadaci sa rešenjima",
  );
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 2 })).toHaveCount(10);
  const rail = page.getByRole("complementary", { name: "Zadaci" });
  const logarithms = rail.getByRole("link", { name: "3 Logaritmi" });
  await logarithms.click();
  await expect(page).toHaveURL(/#task-3$/);
  await expect(logarithms).toHaveAttribute("aria-current", "page");
  await main.getByRole("link", { name: "Reši kao test" }).click();
  await expect(page).toHaveURL(/\/variants\/ftn-p1-2025$/);
});

test("the phone test bar switches tasks", { tag: "@mobile" }, async ({
  page,
}) => {
  await page.goto(at("/variants/ftn-p1-2025"));
  await answer(page, "2");
  await page.getByRole("button", { name: "Sledeći" }).click();
  await expect(page.getByText("Zadatak 2 · 6 bodova")).toBeVisible();
  const first = page.getByRole("button", {
    name: "Zadatak 1, odgovoren",
    exact: true,
  });
  await expect(
    page.getByRole("button", { name: "Zadatak 2, bez odgovora", exact: true }),
  ).toHaveAttribute("aria-current", "step");
  await first.click();
  await expect(page.getByText("Zadatak 1 · 6 bodova")).toBeVisible();
  await expect(first).toHaveAttribute("aria-current", "step");
  await expect(page.getByRole("banner")).toBeHidden();
});

test("the next and the previous task start from their heading", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto(at("/variants/set-kb-003.eks-001"));
  const task = page.getByRole("article");
  const first = task.getByRole("heading", { name: /^Zadatak 1 ·/ });
  const second = task.getByRole("heading", { name: /^Zadatak 2 ·/ });
  await expect(first).toBeVisible();
  await scrollToEnd(page);
  await expect(first).not.toBeInViewport();
  await page.getByRole("button", { name: "Sledeći" }).click();
  await expect(second).toBeFocused();
  await expect(second).toBeInViewport({ ratio: 1 });
  await scrollToEnd(page);
  await page.getByRole("button", { name: "Prethodni" }).click();
  await expect(first).toBeFocused();
  await expect(first).toBeInViewport({ ratio: 1 });
});

test("a task picked in the rail starts from its heading", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 400 });
  await page.goto(at("/variants/set-eks-001.vek-002"));
  const second = page
    .getByRole("complementary", { name: "Zadaci" })
    .getByRole("navigation")
    .getByRole("button")
    .nth(1);
  const heading = page
    .getByRole("article")
    .getByRole("heading", { name: /^Zadatak 2 ·/ });
  await second.click();
  await expect(heading).toBeInViewport({ ratio: 1 });
  await scrollToEnd(page);
  await expect(heading).not.toBeInViewport();
  await second.click();
  await expect(heading).toBeInViewport({ ratio: 1 });
  await expect(second).toBeFocused();
});

test("a composed test swaps an unanswered task and keeps the answers", async ({
  page,
}) => {
  await page.goto(at("/variants/set-kb-003.eks-001"));
  await answer(page, "5");
  const before = page.url();
  await page.getByRole("button", { name: "Sledeći" }).click();
  await page.getByRole("button", { name: "Zameni zadatak 2" }).click();
  await expect(page).not.toHaveURL(before);
  await expect(page).toHaveURL(/\/v\/[2-9A-HJKMNP-Z]{5}$/);
  const rail = page.getByRole("complementary", { name: "Zadaci" });
  await expect(rail.getByText("Odgovoreno 1 od 2")).toBeVisible();
  await expect(page.getByText("Zadatak 2 · 6 bodova")).toBeVisible();
  await answer(page, "1");
  await expect(
    page.getByRole("button", { name: "Zameni zadatak 2" }),
  ).toHaveCount(0);
});

const reviewed = /\/review\/[0-9a-f]{8}$/;

const draftAnswers = async (db: Client, profileId: string) => {
  const { rows } = await db.query<{ draft: TestDraft }>(
    `select draft from test_sessions
     where profile_id = $1 and draft is not null order by updated_at`,
    [profileId],
  );
  return rows.map(({ draft }) => draft.answers.flat().filter(Boolean));
};

const finishedAnswers = async (db: Client, profileId: string) => {
  const { rows } = await db.query<{ answers: string[] }>(
    `select array_remove(array_agg(a.answers[1]
       order by array_position(t.task_ids, a.task_id)), null) as answers
     from test_sessions t
       left join task_sessions s on s.test_session_id = t.id
       left join attempts a on a.session_id = s.id
     where t.profile_id = $1 and t.finished_at is not null
     group by t.id order by t.finished_at`,
    [profileId],
  );
  return rows.map(({ answers }) => answers);
};

async function openOtherDevice(page: Page) {
  const browser = page.context().browser();
  const other = await browser?.newContext({
    storageState: { cookies: await page.context().cookies(), origins: [] },
  });
  if (!other) throw new Error("the page has no browser");
  const device = await other.newPage();
  await device.goto(page.url());
  await expect(device.getByText("Zadatak 2 · 6 bodova")).toBeVisible();
  return device;
}

async function finishOnOtherDevice(page: Page) {
  const device = await openOtherDevice(page);
  await finish(device);
  await expect(device).toHaveURL(reviewed);
  await device.context().close();
}

test("a swapped test finished after the first one has its own task sessions", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await page.goto(at("/variants/set-kb-003.eks-001"));
  const first = page.url();
  await answer(page, "5");
  await expect.poll(() => draftAnswers(auth.db, profileId)).toEqual([["5"]]);
  await finishOnOtherDevice(page);
  await page.getByRole("button", { name: "Sledeći" }).click();
  await page.getByRole("button", { name: "Zameni zadatak 2" }).click();
  await expect(page).not.toHaveURL(first);
  await expect(page.getByText("Zadatak 2 · 6 bodova")).toBeVisible();
  await answer(page, "1");
  await finish(page);
  await expect(page).toHaveURL(reviewed);
  expect(await finishedAnswers(auth.db, profileId)).toEqual([
    ["5"],
    ["5", "1"],
  ]);
});

const variant = at("/variants/ftn-p1-2025");

test("an answer given after another device finished the test is in a second test", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await page.goto(variant);
  await answer(page, "2");
  await expect.poll(() => draftAnswers(auth.db, profileId)).toEqual([["2"]]);
  await finishOnOtherDevice(page);
  await page.getByRole("button", { name: "Sledeći" }).click();
  await expect(page.getByText("Zadatak 2 · 6 bodova")).toBeVisible();
  await answer(page, "9");
  await expect
    .poll(() => draftAnswers(auth.db, profileId))
    .toEqual([["2", "9"]]);
  await finish(page);
  await expect(page).toHaveURL(reviewed);
  expect(await finishedAnswers(auth.db, profileId)).toEqual([
    ["2"],
    ["2", "9"],
  ]);
});

test("a test finished on another device opens its result and starts again empty", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await page.goto(variant);
  await answer(page, "2");
  await expect.poll(() => draftAnswers(auth.db, profileId)).toEqual([["2"]]);
  await page.reload();
  const rail = page.getByRole("complementary", { name: "Zadaci" });
  await expect(rail.getByText("Odgovoreno 1 od 10")).toBeVisible();
  await finishOnOtherDevice(page);
  await rail.getByRole("button", { name: /Logaritmi/ }).click();
  await expect(page).toHaveURL(reviewed);
  expect(await finishedAnswers(auth.db, profileId)).toEqual([["2"]]);
  await page.getByRole("link", { name: "Reši ponovo" }).click();
  await expect(page).toHaveURL(variant);
  await expect(rail.getByText("Odgovoreno 0 od 10")).toBeVisible();
});

test("a reload of a test finished on another device opens its result", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await page.goto(variant);
  await answer(page, "2");
  await expect.poll(() => draftAnswers(auth.db, profileId)).toEqual([["2"]]);
  await finishOnOtherDevice(page);
  await page.reload();
  await expect(page).toHaveURL(reviewed);
  expect(await finishedAnswers(auth.db, profileId)).toEqual([["2"]]);
  expect(await draftAnswers(auth.db, profileId)).toEqual([]);
});

const isSubmit = (request: Request) =>
  request.method() === "POST" && !!request.postData()?.includes('"tz":');

test("a test sent again after a lost response is finished once", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await page.goto(variant);
  await answer(page, "2");
  let lost = 0;
  await page.route(`**${variant}`, async (route) => {
    if (!isSubmit(route.request()) || lost++ > 0) return route.fallback();
    await route.fetch({ maxRedirects: 0 });
    await route.abort();
  });
  await finish(page);
  await expect(page).toHaveURL(reviewed);
  expect(lost).toBe(2);
  expect(await finishedAnswers(auth.db, profileId)).toEqual([["2"]]);
});

const storedTests = async (db: Client, profileId: string) => {
  const { rows } = await db.query(
    "select * from test_sessions where profile_id = $1",
    [profileId],
  );
  return rows;
};

for (const saved of [true, false])
  test(`a test keeps its answers when the session is lost before ${saved ? "a save" : "the submit"}`, async ({
    page,
    context,
    auth,
  }) => {
    const { profileId } = await auth.signIn();
    await page.goto(variant);
    await answer(page, "2");
    await expect.poll(() => draftAnswers(auth.db, profileId)).toEqual([["2"]]);
    const before = await storedTests(auth.db, profileId);
    if (!saved)
      await page.route(`**${variant}`, (route) =>
        route.request().method() === "POST" && !isSubmit(route.request())
          ? route.fulfill({ status: 500 })
          : route.fallback(),
      );
    await context.clearCookies();
    await page.getByRole("button", { name: "Sledeći" }).click();
    await expect(page.getByText("Zadatak 2 · 6 bodova")).toBeVisible();
    await answer(page, "9");
    const guest = () => guestProfileId(context, auth.db);
    if (saved)
      await expect
        .poll(async () => draftAnswers(auth.db, await guest()))
        .toEqual([["2", "9"]]);
    await finish(page);
    await expect(page).toHaveURL(reviewed);
    await expect(page.getByText("od 60 bodova")).toBeVisible();
    expect(await finishedAnswers(auth.db, await guest())).toEqual([["2", "9"]]);
    expect(await storedTests(auth.db, profileId)).toEqual(before);
  });

const isSave = (request: Request) =>
  request.method() === "POST" &&
  !!request.postData()?.includes('"draft":') &&
  !isSubmit(request);

test("a draft save that fails is sent again", async ({ page, auth }) => {
  const { profileId } = await auth.signIn();
  await page.goto(variant);
  await answer(page, "2");
  await expect.poll(() => draftAnswers(auth.db, profileId)).toEqual([["2"]]);
  let failures = 0;
  await page.route("**", (route, request) =>
    isSave(request) && failures++ === 0
      ? route.fulfill({ status: 500 })
      : route.fallback(),
  );
  await page.locator("math-field").first().press("0");
  await expect.poll(() => failures).toBe(1);
  await expect
    .poll(() => draftAnswers(auth.db, profileId), { timeout: 15 * secondMs })
    .toEqual([["20"]]);
});

test("a draft that the server rejects is sent once", async ({ page }) => {
  let saves = 0;
  await page.route("**", (route, request) => {
    if (!isSave(request)) return route.fallback();
    saves += 1;
    return route.continue({
      postData: request.postData()?.replace('"draft":', '"wrong":'),
    });
  });
  await page.goto(variant);
  await answer(page, "2");
  await expect.poll(() => saves).toBe(1);
  await page.waitForTimeout(12 * secondMs);
  expect(saves).toBe(1);
});

const openMenuLink = async (page: Page) => {
  await page
    .getByRole("navigation", { name: "Glavna navigacija" })
    .getByRole("link", { name: "Testovi" })
    .click();
  await expect(page).toHaveURL(at("/variants"));
};

test("an answer is saved when the student leaves the test at once", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await page.goto(variant);
  await answer(page, "2");
  await openMenuLink(page);
  await expect.poll(() => draftAnswers(auth.db, profileId)).toEqual([["2"]]);
});

const openedTestId = (page: Page) =>
  page.evaluate(() => {
    const { state } = JSON.parse(localStorage["do-indeksa-exam"]);
    return Object.values<{ testId: string }>(state.tests)[0]?.testId;
  });

test("the first answer of a guest who left at once is saved on return", async ({
  page,
  context,
  auth,
}) => {
  await page.goto(variant);
  await answer(page, "2");
  const testId = await openedTestId(page);
  const sent = page.waitForResponse((response) => isSave(response.request()));
  await openMenuLink(page);
  await sent;
  expect(await guestToken(context)).toBeUndefined();
  await page.goBack();
  await expect(page).toHaveURL(variant);
  await expect.poll(() => guestToken(context)).toBeDefined();
  const profileId = await guestProfileId(context, auth.db);
  await expect.poll(() => draftAnswers(auth.db, profileId)).toEqual([["2"]]);
  expect(await openedTestId(page)).toBe(testId);
});

test("an answer given before leaving joins the newer draft of another device", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  const drafts = () => draftAnswers(auth.db, profileId);
  await page.goto(variant);
  await answer(page, "2");
  await expect.poll(drafts).toEqual([["2"]]);
  const device = await openOtherDevice(page);
  await answer(device, "9");
  await expect.poll(drafts).toEqual([["2", "9"]]);
  await device.context().close();
  await page.locator("math-field").first().press("0");
  await openMenuLink(page);
  await expect.poll(drafts).toEqual([["20", "9"]]);
});

test("a hidden page saves its draft at once", async ({ page, auth }) => {
  const { profileId } = await auth.signIn();
  await page.goto(variant);
  await answer(page, "2");
  await expect.poll(() => draftAnswers(auth.db, profileId)).toEqual([["2"]]);
  await page.locator("math-field").first().press("0");
  await expect(page.locator("input[name=answer]").first()).toHaveValue("20");
  const saved = page.waitForRequest(isSave, { timeout: secondMs });
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { value: "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await saved;
  await expect.poll(() => draftAnswers(auth.db, profileId)).toEqual([["20"]]);
});

const openTask = (page: Page, topic: RegExp) =>
  page
    .getByRole("complementary", { name: "Zadaci" })
    .getByRole("button", { name: topic })
    .click();

test("two devices answer tasks of one test in turn", async ({ page, auth }) => {
  const { profileId } = await auth.signIn();
  const drafts = () => draftAnswers(auth.db, profileId);
  await page.goto(variant);
  await answer(page, "2");
  await expect.poll(drafts).toEqual([["2"]]);
  const device = await openOtherDevice(page);
  await answer(device, "9");
  await expect.poll(drafts).toEqual([["2", "9"]]);
  await openTask(page, /Eksponencijalne/);
  await expect(page.getByText("Zadatak 4 · 6 bodova")).toBeVisible();
  await answer(page, "4");
  await expect.poll(drafts).toEqual([["2", "9", "4"]]);
  await expect(page.getByText("Odgovoreno 3 od 10").first()).toBeVisible();
  await expect(page.getByText("Zadatak 4 · 6 bodova")).toBeVisible();
  await openTask(device, /Trigonometrija/);
  await answer(device, "5");
  await finish(device);
  await expect(device).toHaveURL(reviewed);
  expect(await finishedAnswers(auth.db, profileId)).toEqual([
    ["2", "9", "4", "5"],
  ]);
  await device.context().close();
});

test("a reload after a save keeps the open task", async ({
  page,
  context,
  auth,
}) => {
  await page.goto(variant);
  await answer(page, "2");
  await expect
    .poll(async () => {
      const guest = await guestProfileId(context, auth.db);
      return guest ? draftAnswers(auth.db, guest) : [];
    })
    .toEqual([["2"]]);
  await page.reload();
  const rail = page.getByRole("complementary", { name: "Zadaci" });
  await expect(rail.getByText("Odgovoreno 1 od 10")).toBeVisible();
  await expect(page.getByText("Zadatak 1 · 6 bodova")).toBeVisible();
});

test("a test opened in another language shows its title in that language", async ({
  page,
}) => {
  const rail = page.getByRole("complementary");
  await page.goto(variant);
  await expect(rail.getByText("Prijemni 2025")).toBeVisible();
  const testId = await openedTestId(page);
  await page.goto(at("/ru/variants/ftn-p1-2025"));
  await expect(rail.getByText("Экзамен 2025")).toBeVisible();
  expect(await openedTestId(page)).toBe(testId);
});

test("two tabs of one browser share a test", async ({
  page,
  context,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await page.goto(variant);
  const other = await context.newPage();
  await other.goto(variant);
  const rail = other.getByRole("complementary", { name: "Zadaci" });
  await expect(rail.getByText("Odgovoreno 0 od 10")).toBeVisible();
  await answer(page, "2");
  await expect(rail.getByText("Odgovoreno 1 od 10")).toBeVisible();
  const field = other.locator("math-field").first();
  await expect(field).toHaveJSProperty("value", "2");
  await answer(other, "0");
  await expect(page.locator("math-field").first()).toHaveJSProperty(
    "value",
    "20",
  );
  await openTask(other, /Eksponencijalne/);
  await answer(other, "4");
  await finish(page);
  await expect(page).toHaveURL(reviewed);
  expect(await finishedAnswers(auth.db, profileId)).toEqual([["20", "4"]]);
  await other.bringToFront();
  await expect(rail.getByText("Odgovoreno 0 od 10")).toBeVisible();
});

test("answers stay with their tasks when the tasks change places", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await page.goto(variant);
  await answer(page, "2");
  await expect.poll(() => draftAnswers(auth.db, profileId)).toEqual([["2"]]);
  await page.goto(at("/"));
  await page.evaluate(() => {
    const name = "do-indeksa-exam";
    const stored = JSON.parse(localStorage.getItem(name) ?? "");
    for (const test of Object.values<{
      taskIds: string[];
      answers: string[][];
      visits: { task: number }[];
      current: number;
    }>(stored.state.tests)) {
      const last = test.taskIds.length - 1;
      test.taskIds.reverse();
      test.answers.reverse();
      for (const visit of test.visits) visit.task = last - visit.task;
      test.current = last - test.current;
    }
    localStorage.setItem(name, JSON.stringify(stored));
  });
  await page.goto(variant);
  const rail = page.getByRole("complementary", { name: "Zadaci" });
  await expect(
    rail.getByRole("button", { name: /^odgovoren 1 Kompleksni/ }),
  ).toHaveAttribute("aria-current", "step");
  await expect(page.locator("math-field").first()).toHaveJSProperty(
    "value",
    "2",
  );
  await finish(page);
  await expect(page).toHaveURL(reviewed);
  expect(await finishedAnswers(auth.db, profileId)).toEqual([["2"]]);
});

test("the finish dialog is closed when the student returns to the test", async ({
  page,
}) => {
  await page.goto(at("/variants"));
  await hydrated(page);
  await page.locator(`main a[href="${at("/variants/ftn-p1-2025")}"]`).click();
  const button = page
    .getByRole("complementary", { name: "Zadaci" })
    .getByRole("button", { name: "Završi test" });
  await button.click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/variants$/);
  await page.goForward();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(button).toBeVisible();
});

for (const [width, height] of [
  [667, 375],
  [320, 256],
] as const)
  test(`the finish dialog fits a ${width}x${height} screen`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto(at("/variants/ftn-p1-2025"));
    await page
      .getByRole("button", { name: /^Završi( test)?$/ })
      .filter({ visible: true })
      .press("Enter");
    const dialog = page.getByRole("alertdialog");
    await expect
      .poll(async () => (await boxOf(dialog)).bottom)
      .toBeLessThanOrEqual(height);
    expect((await boxOf(dialog)).top).toBeGreaterThanOrEqual(0);
    for (const part of [
      dialog.getByRole("heading"),
      dialog.getByText("Odgovoreno"),
      dialog.getByRole("button", { name: "Nastavi" }),
      dialog.getByRole("button", { name: "Završi test" }),
    ]) {
      await part.scrollIntoViewIfNeeded();
      await expect(part).toBeInViewport({ ratio: 1 });
    }
  });

test("the test rail scrolls as a whole on a phone in landscape", async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto(at("/variants/ftn-p1-2025"));
  const rail = page.getByRole("complementary", { name: "Zadaci" });
  const rows = rail.getByRole("navigation").getByRole("button");
  await expect(rows).toHaveCount(10);
  await rail.hover();
  await page.mouse.wheel(0, 150);
  await expect
    .poll(() =>
      rows.evaluateAll(
        (all) =>
          new Promise<number>((resolve) => {
            const seen = new IntersectionObserver((entries) => {
              seen.disconnect();
              resolve(
                entries.filter((row) => row.intersectionRatio > 0.99).length,
              );
            });
            for (const row of all) seen.observe(row);
          }),
      ),
    )
    .toBeGreaterThanOrEqual(4);
  await rows.last().click();
  await expect(page.getByText("Zadatak 10 · 6 bodova")).toBeVisible();
});
