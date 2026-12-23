import type { Page, Request } from "@playwright/test";
import type { Client } from "pg";
import { adoptGuestCookie } from "../src/lib/cookies";
import { dayMs } from "../src/lib/dates";
import {
  answer,
  at,
  expect,
  fromOldRelease,
  guestProfileId,
  guestToken,
  holdActions,
  hydrated,
  seedAttempt,
  test,
} from "./fixtures";

const count = async (db: Client, table: string, column: string, id: string) =>
  (
    await db.query(
      `select count(*)::int as n from ${table} where ${column} = $1`,
      [id],
    )
  ).rows[0].n;

const userExists = async (db: Client, id: string) =>
  (await db.query(`select 1 from "user" where id = $1`, [id])).rowCount;

async function deleteAccount(page: Page) {
  await page.getByRole("button", { name: "Obriši nalog" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Obriši nalog" })
    .click();
  await expect(page.getByText("Nalog i napredak su obrisani.")).toBeVisible();
}

test("a user deletes the account", async ({ page, auth }) => {
  const { userId, profileId } = await auth.signIn();
  await seedAttempt(auth.db, profileId, "eks-001", true);
  await page.addInitScript(() =>
    localStorage.setItem(
      "do-indeksa-exam",
      JSON.stringify({ state: { tests: { seeded: {} } }, version: 4 }),
    ),
  );
  await page.goto("/privacy");
  await deleteAccount(page);
  await expect(
    page.getByRole("banner").getByRole("button", { name: "Prijavi se" }),
  ).toBeVisible();
  expect(await userExists(auth.db, userId)).toBe(0);
  expect(await count(auth.db, "session", "user_id", userId)).toBe(0);
  expect(await count(auth.db, "profiles", "id", profileId)).toBe(0);
  expect(await count(auth.db, "attempts", "profile_id", profileId)).toBe(0);
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("do-indeksa-exam") ?? "").state.tests,
    ),
  ).toEqual({});
});

test("deleting the account clears the visit in the bank", async ({
  page,
  auth,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { profileId } = await auth.signIn();
  await seedAttempt(auth.db, profileId, "eks-001", true);
  await page.goto(at("/bank/eks-002"));
  const rows = page
    .getByRole("complementary", { name: "Preporučeno" })
    .locator("a[data-id]");
  await expect(rows.first()).toHaveAttribute("data-id", "eks-001");
  await hydrated(page);
  const skip = page.getByRole("link", { name: "Preskoči" });
  const next = (await skip.getAttribute("href")) ?? "";
  await skip.click();
  await expect(page).toHaveURL(next);
  await expect(rows.nth(2)).toHaveAttribute("aria-current", "page");

  await page
    .getByRole("contentinfo")
    .getByRole("link", { name: "Privatnost" })
    .click();
  await expect(page).toHaveURL("/privacy");
  await deleteAccount(page);
  await page.goBack();
  await expect(page).toHaveURL(next);
  await expect(rows.first()).toHaveAttribute("aria-current", "page");
});

test("a stale session signs in again before deleting", async ({
  page,
  auth,
}) => {
  await page.route("**/api/auth/sign-in/social", (route) => route.abort());
  const { userId, profileId } = await auth.signIn(2 * dayMs);
  await seedAttempt(auth.db, profileId, "eks-001", true);
  await page.goto("/privacy");
  await page.getByRole("button", { name: "Obriši nalog" }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "Obriši nalog" }).click();

  await expect(dialog).toContainText("prvo se ponovo prijavi");
  const signInRequest = page.waitForRequest("**/api/auth/sign-in/social");
  await dialog
    .getByRole("button", { name: "Prijavi se preko Google-a" })
    .click();
  await signInRequest;
  expect(await userExists(auth.db, userId)).toBe(1);
  expect(await count(auth.db, "attempts", "profile_id", profileId)).toBe(1);
});

const solvedTask = (page: Page, id: string) =>
  page.getByRole("main").locator(`a[href$="/bank/${id}"]`);

test("signing out hides the account's progress", async ({ page, auth }) => {
  const { profileId } = await auth.signIn();
  await seedAttempt(auth.db, profileId, "eks-001", true);
  await page.goto(at("/bank?status=solved"));
  await expect(solvedTask(page, "eks-001").first()).toBeVisible();

  await page.getByRole("button", { name: "Nalog" }).click();
  await page.getByRole("menuitem", { name: "Odjavi se" }).click();
  await expect(
    page.getByRole("banner").getByRole("button", { name: "Prijavi se" }),
  ).toBeVisible();
  await expect(solvedTask(page, "eks-001")).toHaveCount(0);
});

test("signing out clears the pages opened before", async ({ page, auth }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { profileId } = await auth.signIn();
  await seedAttempt(auth.db, profileId, "eks-002", true, 30);
  await page.goto(at("/bank/eks-001"));
  const rail = page.getByRole("complementary", { name: "Preporučeno" });
  const earlier = rail.getByRole("heading").getByRole("button");
  const field = page.locator("math-field").first();
  await expect(earlier).toHaveCount(1);
  await answer(page, "7");
  const upcoming = rail.locator("a[data-id]:not([aria-current])").first();
  const next = await upcoming.getAttribute("data-id");
  await upcoming.click();
  await expect(page).toHaveURL(new RegExp(`${next}$`));

  await page.getByRole("button", { name: "Nalog" }).click();
  await page.getByRole("menuitem", { name: "Odjavi se" }).click();
  await expect(
    page.getByRole("banner").getByRole("button", { name: "Prijavi se" }),
  ).toBeVisible();
  await expect(rail.locator(`a[data-id="${next}"]`)).toBeVisible();
  await expect(earlier).toHaveCount(0);

  await page.goBack();
  await expect(page).toHaveURL(/eks-001$/);
  await expect(field).toHaveJSProperty("value", "");
  await expect(earlier).toHaveCount(0);
});

const solveAsGuest = async (page: Page) => {
  await page.goto(at("/bank/eks-001"));
  await answer(page, "2");
  await page.getByRole("button", { name: "Proveri" }).click();
  await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
};

const isAction = (request: Request) => "next-action" in request.headers();

const hasGuestCookie = async (page: Page) =>
  (await guestToken(page.context())) !== undefined;

const hasAdoptionMark = async (page: Page) =>
  (await page.context().cookies()).some((c) => c.name === adoptGuestCookie);

test("deleting the account queues every profile of the student for erasure", async ({
  page,
  auth,
  baseURL,
}) => {
  await page
    .context()
    .addCookies([{ name: "analytics", value: "off", url: baseURL }]);
  await solveAsGuest(page);
  const guest = await guestProfileId(page.context(), auth.db);
  const { profileId } = await auth.signIn();
  await page.goto("/privacy");
  await expect.poll(() => hasGuestCookie(page)).toBe(false);
  await deleteAccount(page);

  const queued = await auth.db.query(
    `delete from analytics_erasures where profile_id = any($1)`,
    [[profileId, guest]],
  );
  expect(queued.rowCount).toBe(2);
});

test("signing in keeps what a guest solved", async ({ page, auth }) => {
  await solveAsGuest(page);
  await auth.signIn();
  await page.goto(at("/bank?status=solved"));
  await expect.poll(() => hasGuestCookie(page)).toBe(false);
  await expect(solvedTask(page, "eks-001").first()).toBeVisible();
  await expect(page.getByText("spojen sa nalogom")).toHaveCount(0);
});

test("signing in to an account with history merges both", async ({
  page,
  auth,
}) => {
  await solveAsGuest(page);
  const { profileId } = await auth.signIn();
  await seedAttempt(auth.db, profileId, "fun-002", true);
  await page.goto(at("/bank?status=solved"), { waitUntil: "commit" });
  await expect(
    page.getByText("Napredak sa ovog uređaja je spojen sa nalogom."),
  ).toBeVisible();
  expect(await hasGuestCookie(page)).toBe(false);
  await expect(solvedTask(page, "eks-001").first()).toBeVisible();
  await expect(solvedTask(page, "fun-002").first()).toBeVisible();
});

test("the page reacts while the guest progress is merged", async ({
  page,
  auth,
}) => {
  await solveAsGuest(page);
  const { profileId } = await auth.signIn();
  await seedAttempt(auth.db, profileId, "fun-002", true);
  const release = await holdActions(page);
  const merging = page.waitForRequest(isAction);
  await page.goto(at("/bank"));
  await merging;
  await hydrated(page);
  let loads = 0;
  page.on("load", () => {
    loads += 1;
  });
  await page
    .getByRole("combobox", { name: "Moj status" })
    .selectOption("solved");
  await expect(page).toHaveURL(/status=solved/);
  await expect(solvedTask(page, "fun-002").first()).toBeVisible();
  await expect(solvedTask(page, "eks-001")).toHaveCount(0);

  release();
  await expect(
    page.getByText("Napredak sa ovog uređaja je spojen sa nalogom."),
  ).toBeVisible();
  await expect(solvedTask(page, "eks-001").first()).toBeVisible();
  expect(loads).toBe(0);
});

test("a failed merge runs again on the next page load", async ({
  page,
  auth,
}) => {
  await solveAsGuest(page);
  await auth.signIn();
  await page.route("**", (route) =>
    isAction(route.request())
      ? route.fulfill({ status: 500 })
      : route.fallback(),
  );
  const failed = page.waitForResponse((response) =>
    isAction(response.request()),
  );
  await page.goto(at("/bank?status=solved"));
  await failed;
  expect(await hasGuestCookie(page)).toBe(true);
  expect(await hasAdoptionMark(page)).toBe(true);

  await page.unrouteAll();
  await page.reload();
  await expect.poll(() => hasGuestCookie(page)).toBe(false);
  expect(await hasAdoptionMark(page)).toBe(false);
  await expect(solvedTask(page, "eks-001").first()).toBeVisible();
});

test("a page of an old release merges the guest without a refresh", async ({
  page,
  auth,
}) => {
  await solveAsGuest(page);
  const { profileId } = await auth.signIn();
  await seedAttempt(auth.db, profileId, "fun-002", true);
  await fromOldRelease(page);
  const merged = page.waitForResponse((response) =>
    isAction(response.request()),
  );
  await page.goto(at("/bank?status=solved"));
  expect((await merged).headers()).not.toHaveProperty("x-action-revalidated");
  await expect(
    page.getByText("Napredak sa ovog uređaja je spojen sa nalogom."),
  ).toBeVisible();
  expect(await hasAdoptionMark(page)).toBe(true);

  await page.unrouteAll();
  await page.reload();
  await expect.poll(() => hasGuestCookie(page)).toBe(false);
  expect(await hasAdoptionMark(page)).toBe(false);
  await expect(solvedTask(page, "eks-001").first()).toBeVisible();
  await expect(solvedTask(page, "fun-002").first()).toBeVisible();
});

test("an action merges the guest when the page could not", async ({
  page,
  auth,
}) => {
  await solveAsGuest(page);
  const guest = await guestProfileId(page.context(), auth.db);
  await seedAttempt(auth.db, guest, "fun-002", true, 2);
  const { profileId } = await auth.signIn();
  await page.route("**", (route) => {
    const request = route.request();
    return isAction(request) && !request.postData()?.includes("fun-002")
      ? route.fulfill({ status: 500 })
      : route.fallback();
  });
  await page.goto(at("/bank/fun-002"));
  await expect.poll(() => hasGuestCookie(page)).toBe(false);
  const sessions = await auth.db.query(
    `select kind from task_sessions
     where profile_id = $1 and task_id = 'fun-002' order by started_at`,
    [profileId],
  );
  expect(sessions.rows).toEqual([{ kind: "first" }, { kind: "retry" }]);
});

test("a merge without a session removes only the mark", async ({
  page,
  baseURL,
}) => {
  await solveAsGuest(page);
  await page
    .context()
    .addCookies([{ name: adoptGuestCookie, value: "1", url: baseURL }]);
  await page.goto(at("/bank"));
  await expect.poll(() => hasAdoptionMark(page)).toBe(false);
  expect(await hasGuestCookie(page)).toBe(true);
});

test("the account menu links to the statistics only inside an exam", async ({
  page,
  auth,
}) => {
  await auth.signIn();
  await page.goto(at("/ru/bank"));
  await page.getByRole("button", { name: "Аккаунт" }).click();
  await expect(
    page.getByRole("menuitem", { name: "Статистика" }),
  ).toHaveAttribute("href", "/ru/ftn/p1/stats");
  await expect(
    page.getByRole("menuitem", { name: "Конфиденциальность" }),
  ).toHaveAttribute("href", "/ru/privacy");

  await page.goto("/ru/privacy");
  await page.getByRole("button", { name: "Аккаунт", exact: true }).click();
  await expect(
    page.getByRole("menuitem", { name: "Конфиденциальность" }),
  ).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Статистика" })).toHaveCount(
    0,
  );
});

test("signing in returns to the same address", async ({ page }) => {
  await page.route("**/api/auth/sign-in/social", (route) => route.abort());
  await page.goto(at("/ru/bank/eks-001"));
  const signInRequest = page.waitForRequest("**/api/auth/sign-in/social");
  await page.getByRole("banner").getByRole("button", { name: "Войти" }).click();
  expect((await signInRequest).postDataJSON().callbackURL).toBe(
    "/ru/ftn/p1/bank/eks-001",
  );
});
