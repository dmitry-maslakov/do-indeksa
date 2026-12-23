import type { Page } from "@playwright/test";
import type { Client } from "pg";
import { secondMs } from "../src/lib/dates";
import {
  answer,
  at,
  expect,
  finish,
  overflow,
  scrollToEnd,
  test,
} from "./fixtures";

async function finishSet(page: Page) {
  await page.goto(at("/variants/set-eks-001"));
  await answer(page, "0");
  await finish(page);
}

const shownTask = (page: Page) => page.getByRole("article");

async function expectAnswers(page: Page, errors: string[]) {
  await expect(page.getByText("od 6 bodova")).toBeVisible();
  const task = shownTask(page);
  await expect(task).toContainText("Eksponencijalne");
  await expect(task).toContainText("0 od 6");
  const cells = task.getByRole("table", { name: "Odgovori" }).getByRole("cell");
  await expect(cells.nth(0).getByRole("math").last()).toHaveText("0");
  await expect(cells.nth(1).getByRole("math").last()).toHaveText("2");
  await expect(
    task.getByRole("link", { name: "Otvori u banci" }),
  ).toHaveAttribute("href", /\/bank\/eks-001$/);
  expect(errors).toEqual([]);
}

interface Draft {
  draft: { answers: string[][] };
}

const unfinished =
  "select draft from test_sessions where profile_id = $1 and finished_at is null";

async function storedTest(db: Client, profileId: string) {
  const { rows } = await db.query(
    `select count(s.id)::int as visits
     from test_sessions t join task_sessions s on s.test_session_id = t.id
     where t.profile_id = $1 group by t.id`,
    [profileId],
  );
  return rows;
}

test("a guest reviews a finished test and finds it in history", {
  tag: "@responsive",
}, async ({ page, context, errors }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await finishSet(page);
  await expect(page).toHaveURL(/\/review\/[0-9a-f]{8}$/);
  const review = new URL(page.url()).pathname;
  await page.getByRole("button", { name: "Podeli" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
    /\/(v\/[2-9A-HJKMNP-Z]{5}|variants\/set-eks-001)\?utm_source=share&utm_medium=variant$/,
  );
  await page.getByText("Ovo je procena — kako bodujemo?").click();
  await expect(
    page.getByText("ovo procena, a ne zvaničan rezultat", { exact: false }),
  ).toBeVisible();
  await expectAnswers(page, errors);
  await page.goto(at("/variants?tab=history"));
  await expect(page.locator(`main a[href$="${review}"]`)).toBeVisible();
});

test("every row of an answer table names its part", async ({ page }) => {
  test.skip(
    process.env.CONTENT_DIR === "bank",
    "the parts are checked on the public sample task",
  );
  await page.goto(at("/variants/set-kb-003"));
  await answer(page, "6");
  await finish(page);
  const table = page.getByRole("table", { name: "Odgovori" });
  await expect(table.getByRole("rowheader")).toHaveText([
    "a)",
    "a)",
    "b)",
    "b)",
  ]);
});

test("a result link that was not copied shows an error", async ({ page }) => {
  await finishSet(page);
  await expect(page).toHaveURL(/\/review\/[0-9a-f]{8}$/);
  const share = page.getByRole("button", { name: "Podeli" });
  const failed = page.getByText("Nešto nije uspelo.");
  const breakClipboard = (name: string) =>
    page.evaluate((name) => {
      navigator.clipboard.writeText = async () => {
        throw new DOMException("denied", name);
      };
    }, name);
  await breakClipboard("AbortError");
  await share.click();
  await expect(failed).toHaveCount(0);
  await breakClipboard("NotAllowedError");
  await share.click();
  await expect(failed).toBeVisible();
  await expect(share).toBeVisible();
});

test("finishing a test right after an answer sends no late draft save", async ({
  page,
  errors,
}) => {
  const conflicts: string[] = [];
  page.on("response", (response) => {
    const request = response.request();
    if (request.method() === "POST" && response.status() === 409)
      conflicts.push(request.url());
  });
  await finishSet(page);
  await expect(page).toHaveURL(/\/review\/[0-9a-f]{8}$/);
  await page.waitForTimeout(2 * secondMs);
  await page.waitForLoadState("networkidle");
  expect(conflicts).toEqual([]);
  expect(errors).toEqual([]);
});

test("a guest is offered to save a test result", {
  tag: "@responsive",
}, async ({ page, errors }) => {
  await finishSet(page);
  const strip = page.getByRole("region", { name: "Sačuvaj napredak" });
  await expect(strip).toContainText("Rezultat testa je samo na ovom uređaju");
  await page.route("**/api/auth/sign-in/social", (route) =>
    route.fulfill({ json: { redirect: false } }),
  );
  const signIn = page.waitForRequest("**/api/auth/sign-in/social");
  await strip.getByRole("button", { name: "Sačuvaj" }).click();
  expect((await signIn).postDataJSON()).toMatchObject({
    additionalData: { from: "result" },
  });
  await strip.getByRole("button", { name: "Zatvori" }).click();
  await expect(strip).toBeHidden();
  expect(errors).toEqual([]);
});

test("a solution viewed in the review leaves the task open in the bank", async ({
  page,
  errors,
}) => {
  await finishSet(page);
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      (response.request().postData() ?? "").includes('"taskId":"eks-001"'),
  );
  await shownTask(page).getByRole("button", { name: "Rešenje" }).click();
  await saved;

  await page.goto(at("/bank/eks-001"));
  await answer(page, "2");
  await page.getByRole("button", { name: "Proveri" }).click();
  await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a signed-in user reviews a finished test", {
  tag: "@responsive",
}, async ({ page, auth, errors }) => {
  const { profileId } = await auth.signIn();
  await finishSet(page);
  await expect(page).toHaveURL(/\/review\/[0-9a-f]{8}$/);
  await expectAnswers(page, errors);
  await expect(
    page.getByRole("region", { name: "Sačuvaj napredak" }),
  ).toHaveCount(0);
  expect(await storedTest(auth.db, profileId)).toEqual([{ visits: 1 }]);
});

test("a review keeps the rules the test was finished under", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await finishSet(page);
  await expect(page).toHaveURL(/\/review\/[0-9a-f]{8}$/);
  await expect(page.getByText("od 6 bodova")).toBeVisible();
  const rules = {
    weekly: true,
    penalty: { wrong: { points: 2 }, blank: 1 },
    places: { "eks-001": { points: 9, minutes: 20 } },
  };
  await auth.db.query(
    "update test_sessions set rules = $2 where profile_id = $1",
    [profileId, rules],
  );
  await page.reload();
  await expect(page.getByText("od 9 bodova")).toBeVisible();
  await expect(shownTask(page)).toContainText("−2 od 9");
  await page.getByText("Kako bodujemo?", { exact: true }).click();
  await expect(page.getByText("Netačan oduzima 2 boda")).toBeVisible();
  await page.goto(at("/variants?tab=history"));
  await expect(
    page.getByRole("main").getByText("Varijanta nedelje"),
  ).toBeVisible();
});

test("a test starts again right after it is finished", async ({
  page,
  errors,
}) => {
  await finishSet(page);
  await expect(page).toHaveURL(/\/review\/[0-9a-f]{8}$/);
  await page.getByRole("link", { name: "Reši ponovo" }).click();
  await expect(page).toHaveURL(
    /\/(v\/[2-9A-HJKMNP-Z]{5}|variants\/set-eks-001)$/,
  );
  const field = page.locator("math-field").first();
  await expect(field).toBeVisible();
  expect(
    await field.evaluate((el) => (el as HTMLElement & { value: string }).value),
  ).toBe("");
  expect(errors).toEqual([]);
});

test("a test taken again in the same tab is saved as a new draft", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  const drafts = async () => {
    const { rows } = await auth.db.query<Draft>(unfinished, [profileId]);
    return rows.map(({ draft }) => draft.answers);
  };
  await finishSet(page);
  await expect(page).toHaveURL(/\/review\/[0-9a-f]{8}$/);
  await page.getByRole("link", { name: "Reši ponovo" }).click();
  await expect(page).toHaveURL(
    /\/(v\/[2-9A-HJKMNP-Z]{5}|variants\/set-eks-001)$/,
  );
  await answer(page, "3");
  await expect.poll(drafts).toEqual([[["3"]]]);
  expect(await storedTest(auth.db, profileId)).toEqual([{ visits: 1 }]);
});

test("an unfinished test continues from the server on another device", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await page.goto(at("/variants/set-eks-001"));
  const test = page.url();
  await answer(page, "7");
  await expect
    .poll(async () => {
      const { rows } = await auth.db.query<Draft>(unfinished, [profileId]);
      return rows[0]?.draft.answers;
    })
    .toEqual([["7"]]);

  await page.evaluate(() => localStorage.clear());
  await page.goto(test);
  await expect
    .poll(() =>
      page
        .locator("math-field")
        .first()
        .evaluate((el) => (el as HTMLElement & { value: string }).value),
    )
    .toBe("7");
});

test("a test opened again by a link takes the newer draft of another device", async ({
  page,
  context,
  browser,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  const variant = at("/variants/ftn-p1-2025");
  const drafts = async () => {
    const { rows } = await auth.db.query<Draft>(unfinished, [profileId]);
    return rows.map(({ draft }) =>
      draft.answers.slice(0, 2).map(([first]) => first),
    );
  };
  const nav = page.getByRole("navigation", { name: "Glavna navigacija" });
  await page.goto(at("/variants"));
  await page.locator(`main a[href="${variant}"]`).first().click();
  await answer(page, "2");
  await expect.poll(drafts).toEqual([["2", ""]]);
  await nav.getByRole("link", { name: "Testovi" }).click();
  await expect(page).toHaveURL(at("/variants"));

  const other = await browser.newContext();
  await other.addCookies(await context.cookies());
  const device = await other.newPage();
  await device.goto(variant);
  await expect(device.getByText("Zadatak 2 ·")).toBeVisible();
  await answer(device, "9");
  await expect.poll(drafts).toEqual([["2", "9"]]);
  await other.close();

  await page.locator(`main a[href="${variant}"]`).first().click();
  const rail = page.getByRole("complementary", { name: "Zadaci" });
  await expect(rail.getByText("Odgovoreno 2 od 10")).toBeVisible();
  await rail.getByRole("navigation").getByRole("button").nth(1).click();
  await expect(page.getByText("Zadatak 2 ·")).toBeVisible();
  const field = page.locator("math-field").first();
  await expect(field).toHaveJSProperty("value", "9");
  await answer(page, "5");
  await expect(field).toHaveJSProperty("value", "95");
  await expect.poll(drafts).toEqual([["2", "95"]]);
});

test("a task in the result opens another task of its topic to practise", async ({
  page,
  context,
}) => {
  await finishSet(page);
  const task = shownTask(page);
  const topic = await task.getByRole("heading").first().innerText();
  const toBank = task.getByRole("link", { name: "Otvori u banci" });
  const shown = (await toBank.getAttribute("href"))?.split("/").at(-1);
  const opened = context.waitForEvent("page");
  await task.getByRole("link", { name: "Reši sličan" }).click();
  const similar = await opened;
  await expect(similar).toHaveURL(/\/bank\/[^/]+$/);
  expect(similar.url()).not.toMatch(new RegExp(`/bank/${shown}$`));
  await expect(
    similar.getByText(topic, { exact: true }).filter({ visible: true }).first(),
  ).toBeVisible();
});

for (const viewport of [
  { width: 360, height: 740 },
  { width: 1280, height: 800 },
])
  test(`wide formulas stay inside the card at ${viewport.width} px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto(at("/variants/set-log-002.log-001"));
    await finish(page);
    await expect(page).toHaveURL(/\/review\/[0-9a-f]{8}$/);
    for (const number of [1, 2]) {
      const task = page.getByRole("article", { name: `Zadatak ${number}` });
      await expect(task).toBeVisible();
      expect(await overflow(page)).toBe(0);
      const solution = task.getByRole("button", { name: "Rešenje" });
      await solution.click();
      await expect(
        solution.locator("xpath=following-sibling::div").locator(".math-text"),
      ).toBeVisible();
      expect(await overflow(page)).toBe(0);
      if (number === 1)
        await task.getByRole("button", { name: "Sledeći zadatak" }).click();
    }
  });

test("the next and the previous task of a review start from their heading", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto(at("/variants/set-eks-001.vek-002"));
  await finish(page);
  const headingOf = (number: number) =>
    page
      .getByRole("article", { name: `Zadatak ${number}` })
      .getByRole("heading", { level: 2 });
  const previous = page.getByRole("button", { name: "Prethodni zadatak" });
  const next = page.getByRole("button", { name: "Sledeći zadatak" });
  await expect(headingOf(1)).toBeVisible();
  await expect(previous).toBeDisabled();
  await scrollToEnd(page);
  await expect(headingOf(1)).not.toBeInViewport();
  await next.click();
  await expect(headingOf(2)).toBeFocused();
  await expect(headingOf(2)).toBeInViewport({ ratio: 1 });
  await expect(next).toBeDisabled();
  await scrollToEnd(page);
  await previous.click();
  await expect(headingOf(1)).toBeFocused();
  await expect(headingOf(1)).toBeInViewport({ ratio: 1 });
});

test("a statement cut by a narrower screen can be opened", async ({ page }) => {
  test.skip(
    process.env.CONTENT_DIR === "bank",
    "the statement is measured on the public sample task",
  );
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto(at("/variants/set-plan-001"));
  await finish(page);
  const task = shownTask(page);
  await expect(task).toBeVisible();
  const showAll = task.getByRole("button", { name: "Prikaži celo" });
  const showLess = task.getByRole("button", { name: "Prikaži manje" });
  await expect(showAll).toBeHidden();

  await page.setViewportSize({ width: 280, height: 844 });
  await showAll.click();
  await expect(showLess).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.setViewportSize({ width: 280, height: 844 });
  await expect(showLess).toBeVisible();
  await showLess.click();
  await expect(showAll).toBeVisible();
});

test("a missing task has no similar one", async ({ page }) => {
  const response = await page.request.get(at("/bank/similar/nema-zadatka"), {
    maxRedirects: 0,
  });
  expect(response.status()).toBe(404);
});
