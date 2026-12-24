import { randomBytes } from "node:crypto";
import type { APIRequestContext, Page, Response } from "@playwright/test";
import { partition } from "es-toolkit";
import type { Client } from "pg";
import { minuteMs, secondMs } from "@/lib/dates";
import {
  answer,
  at,
  cookieOf,
  expect,
  finish,
  fromOldRelease,
  guestProfileId,
  guestToken,
  hydrated,
  loseFirstReply,
  mathReady,
  seedAttempt,
  test,
} from "./fixtures";

const offline = "Nema internet veze.";
const waiting = "Stranica nastavlja sama kad se veza vrati.";
const unexpected = "Nešto nije uspelo. Pokušaj ponovo.";
const updated = "Sajt je ažuriran. Osveži stranicu.";
const incomplete =
  "Nešto se nije učitalo. Osveži stranicu ili ažuriraj pregledač.";
const chunks = "**/_next/static/chunks/*.js*";

test("an answer checked offline is sent when the connection returns", async ({
  page,
  context,
}) => {
  await page.goto(at("/bank/eks-001"));
  await answer(page, "2");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Proveri" }).click();
  await expect(page.getByText(waiting)).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
  await expect(page.getByText(waiting)).toBeHidden();
});

test("a link pressed offline opens when the connection returns", async ({
  page,
  context,
}) => {
  await page.goto(at("/bank/eks-001"), { waitUntil: "networkidle" });
  const loads: string[] = [];
  page.on("request", (request) => {
    if (request.isNavigationRequest()) loads.push(request.url());
  });
  await context.setOffline(true);
  await page
    .getByRole("navigation", { name: "Glavna navigacija" })
    .getByRole("link", { name: "Testovi" })
    .click();
  await expect(page.getByText(waiting)).toBeVisible();
  const retried = page.waitForResponse(
    (response) => response.url().includes("/variants?_rsc") && response.ok(),
  );
  await context.setOffline(false);
  await retried;
  await expect(page).toHaveURL(at("/variants"));
  await expect(page.locator('a[href$="/variants/ftn-p1-2025"]')).toBeVisible();
  await expect(page.getByText(waiting)).toBeHidden();
  expect(loads).toEqual([]);
});

test("a hint and an answer that get no reply are stored once", async ({
  page,
  auth,
}) => {
  test.setTimeout(minuteMs);
  const { profileId } = await auth.signIn();
  const check = page.getByRole("button", { name: "Proveri" });
  await page.goto(at("/bank/eks-001"));
  await page.waitForLoadState("networkidle");
  await loseFirstReply(page, "part");
  await loseFirstReply(page, "clientId");
  await page.getByRole("button", { name: "Nagoveštaj" }).click();
  await answer(page, "2");
  await check.click();
  await expect(page.getByText(unexpected)).toBeVisible({
    timeout: 35 * secondMs,
  });
  await check.click();
  await expect(page.getByText("uz nagoveštaj")).toBeVisible();
  const { rows } = await auth.db.query(
    `select (select count(*)::int from reveals where profile_id = $1) as reveals,
       (select count(*)::int from attempts where profile_id = $1) as attempts`,
    [profileId],
  );
  expect(rows).toEqual([{ reveals: 1, attempts: 1 }]);
});

test("a test is submitted after a save that gets no reply", async ({
  page,
}) => {
  test.setTimeout(minuteMs);
  await page.goto(at("/variants/ftn-p1-2025"));
  await page.getByRole("timer").waitFor();
  await loseFirstReply(page, "draft");
  const saved = page.waitForRequest((request) =>
    Boolean(request.postData()?.includes('"draft":')),
  );
  await answer(page, "2");
  await saved;
  await finish(page);
  await expect(page).toHaveURL(/\/review\/[0-9a-f]{8}$/, {
    timeout: 25 * secondMs,
  });
});

const withoutActions = (page: Page) =>
  page.route("**", (route, request) =>
    request.headers()["next-action"]
      ? route.fulfill({
          status: 409,
          contentType: "text/plain",
          headers: { "x-nextjs-action-not-found": "1" },
        })
      : route.fallback(),
  );

const isAction = (response: Response) =>
  response.request().headers()["next-action"] !== undefined;

test("a page of an old release keeps the answer it checks", async ({
  page,
}) => {
  const opened = page.waitForResponse(isAction);
  await page.goto(at("/bank/eks-001"));
  await opened;
  await fromOldRelease(page);
  await answer(page, "3");
  const checked = page.waitForResponse(isAction);
  await page.getByRole("button", { name: "Proveri" }).click();
  expect((await checked).headers()).not.toHaveProperty("x-action-revalidated");
  await expect(page.getByText("Nije tačno", { exact: true })).toBeVisible();
  await expect(page.locator("input[name=answer]")).toHaveValue("3");
});

test("an answer that needs a reload is still typed after it", async ({
  page,
}) => {
  const field = page.locator("input[name=answer]");
  const mathField = page.locator("math-field").first();
  const check = page.getByRole("button", { name: "Proveri" });
  await page.goto(at("/bank/eks-001"));
  await answer(page, "3");
  await page.route("**", (route, request) =>
    request.headers()["next-action"]
      ? route.continue({
          headers: { ...request.headers(), "x-deployment-id": "old" },
          postData: request.postData()?.replace(/"clientId":"/, "$&old"),
        })
      : route.fallback(),
  );
  await check.click();
  await expect(page.getByText(updated)).toBeVisible();
  await mathField.press("End");
  await mathField.pressSequentially("4");
  await expect(field).toHaveValue("34");
  await page.unrouteAll();
  await page.reload();
  await expect(field).toHaveValue("34");
  await expect(mathField).toHaveJSProperty("value", "34");
  await check.click();
  await expect(page.getByText("Nije tačno", { exact: true })).toBeVisible();
  await page.reload();
  await expect(check).toBeVisible();
  await expect(field).toHaveValue("");
});

test("a report that was not sent keeps its text and is stored when sent again", async ({
  page,
  context,
  auth,
}) => {
  await page.goto(at("/bank/eks-001"));
  await hydrated(page);
  await page.getByText("Prijavi grešku u zadatku").click();
  const kind = page.getByLabel("Šta nije u redu");
  const message = page.getByLabel("Opiši ukratko");
  const send = page.getByRole("button", { name: "Pošalji" });
  await kind.selectOption({ label: "Pogrešan rezultat" });
  await message.fill("Rezultat je 3.");
  await page.route("**", (route, request) =>
    request.headers()["next-action"]
      ? route.fulfill({ status: 500 })
      : route.fallback(),
  );
  await send.click();
  await expect(page.getByText(unexpected)).toBeVisible();
  await expect(send).toBeEnabled();
  await expect(kind).toHaveValue("answer");
  await expect(message).toHaveValue("Rezultat je 3.");
  await page.unrouteAll();
  await send.click();
  await expect(page.getByText("Hvala! Pogledaćemo zadatak.")).toBeVisible();
  const { rows } = await auth.db.query(
    "delete from reports where profile_id = $1 returning task_id, kind::text, message",
    [await guestProfileId(context, auth.db)],
  );
  expect(rows).toEqual([
    { task_id: "eks-001", kind: "answer", message: "Rezultat je 3." },
  ]);
});

for (const [device, hasTouch] of [
  ["a mouse", false],
  ["a finger", true],
] as const)
  test.describe(`with ${device}`, () => {
    test.use({ hasTouch });

    test("a field that failed to load works after another press", async ({
      page,
    }) => {
      const crashes: string[] = [];
      page.on("pageerror", (error) => crashes.push(error.message));
      let failing = true;
      let failures = 0;
      await page.route(chunks, async (route) => {
        const response = await route.fetch();
        if (failing && (await response.text()).includes("ML__caret")) {
          failures += 1;
          return route.abort();
        }
        return route.fulfill({ response });
      });
      const frame = page.locator("[data-field]").first();
      const press = () => (hasTouch ? frame.tap() : frame.click());
      await page.goto(at("/bank/eks-001"));
      await expect.poll(() => failures).toBeGreaterThan(0);
      await press();
      await expect(page.getByText(/^Nešto nije uspelo/)).toBeVisible();
      failing = false;
      await press();
      await expect(page.locator("math-field").first()).toBeFocused();
      await page.keyboard.type("2");
      await expect(page.locator("input[name=answer]")).toHaveValue("2");
      expect(crashes).toEqual([]);
    });
  });

test("a field removed before it loads throws no error", async ({
  page,
  errors,
}) => {
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route(chunks, async (route) => {
    const response = await route.fetch();
    if ((await response.text()).includes("ML__caret")) await promise;
    return route.fulfill({ response });
  });
  await page.goto(at("/variants/ftn-p1-2025"));
  await page.getByRole("timer").waitFor();
  await expect(page.locator("math-field").first()).toBeAttached();
  await page.getByRole("button", { name: "Sledeći zadatak" }).click();
  await expect(page.getByText("Zadatak 2 ·")).toBeVisible();
  expect(
    await page.evaluate(() => customElements.get("math-field") === undefined),
  ).toBe(true);
  resolve();
  await mathReady(page);
  await page.getByRole("button", { name: "Prethodni", exact: true }).click();
  await expect(page.getByText("Zadatak 1 ·")).toBeVisible();
  await answer(page, "2");
  await expect(page.locator("input[name=answer]").first()).toHaveValue("2");
  expect(errors).toEqual([]);
});

test("the hints and the solution open offline", async ({ page, context }) => {
  await page.goto(at("/bank/eks-001"));
  await mathReady(page);
  await context.setOffline(true);
  await page.getByRole("button", { name: "Nagoveštaj" }).click();
  await expect(page.getByText("kvadrat od", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Rešenje" }).click();
  await expect(page.getByRole("heading", { name: "Rešenje" })).toBeVisible();
  await expect(page.locator("math-field").first()).toHaveJSProperty(
    "value",
    "2",
  );
});

test("a test finished offline is submitted when the connection returns", async ({
  page,
  context,
}) => {
  await page.goto(at("/variants/ftn-p1-2025"));
  await page.getByRole("timer").waitFor();
  await context.setOffline(true);
  await finish(page);
  await expect(page.getByText(waiting)).toBeVisible();
  await context.setOffline(false);
  await expect(page).toHaveURL(/\/review\/[0-9a-f]{8}$/);
});

test("a test finished offline cannot be continued", async ({
  page,
  context,
}) => {
  const dialog = page.getByRole("alertdialog");
  await page.goto(at("/variants/ftn-p1-2025"));
  await page.getByRole("timer").waitFor();
  await answer(page, "2");
  await context.setOffline(true);
  await finish(page);
  await expect(page.getByText(waiting)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Nastavi" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await context.setOffline(false);
  await expect(page).toHaveURL(/\/review\/[0-9a-f]{8}$/);
});

test("a test finished offline takes no answers after back and forward", async ({
  page,
  context,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  const field = page.locator("input[name=answer]").first();
  await page.goto(at("/variants"));
  await hydrated(page);
  await page.locator('a[href$="/variants/ftn-p1-2025"]').first().click();
  await page.getByRole("timer").waitFor();
  await answer(page, "2");
  await context.setOffline(true);
  await finish(page);
  await expect(page.getByText(waiting)).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(at("/variants"));
  await page.goForward();
  await expect(field).toHaveValue("2");
  await page.locator("math-field").first().pressSequentially("5");
  await context.setOffline(false);
  const finished = async () => {
    const { rows } = await auth.db.query(
      "select answers[1] as answer from attempts where profile_id = $1",
      [profileId],
    );
    return rows;
  };
  await expect.poll(finished).toEqual([{ answer: "2" }]);
  await expect(field).toHaveValue("");
});

test("a test that needs a reload keeps its answers", async ({ page }) => {
  await page.goto(at("/variants/ftn-p1-2025"));
  await page.getByRole("timer").waitFor();
  await answer(page, "2");
  await withoutActions(page);
  await finish(page);
  await expect(page.getByText(updated)).toBeVisible();
  await page.unrouteAll();
  await page.getByRole("button", { name: "Osveži", exact: true }).click();
  await expect(page.getByText(updated)).toBeHidden();
  await expect(page.locator("input[name=answer]").first()).toHaveValue("2");
  await finish(page);
  await expect(page).toHaveURL(/\/review\/[0-9a-f]{8}$/);
});

test("a page of an old release gets no new guest profile", async ({
  page,
  context,
}) => {
  await fromOldRelease(page);
  await page.goto(at("/variants/ftn-p1-2025"));
  await page.getByRole("timer").waitFor();
  const saved = page.waitForResponse(isAction);
  await answer(page, "2");
  expect((await saved).headers()).not.toHaveProperty("x-action-revalidated");
  await finish(page);
  await expect(page.getByText(updated)).toBeVisible();
  expect(await guestToken(context)).toBeUndefined();

  await page.unrouteAll();
  await page.getByRole("button", { name: "Osveži", exact: true }).click();
  await expect(page.getByText(updated)).toBeHidden();
  await expect(page.locator("input[name=answer]").first()).toHaveValue("2");
  await finish(page);
  await expect(page).toHaveURL(/\/review\/[0-9a-f]{8}$/);
});

test("a page of an old release keeps the cookies of an expired session", async ({
  page,
  context,
  auth,
}) => {
  const check = page.getByRole("button", { name: "Proveri" });
  const sessionToken = () => cookieOf(context, "better-auth.session_token");
  const { userId } = await auth.signIn();
  const token = await sessionToken();
  const opened = page.waitForResponse(isAction);
  await page.goto(at("/bank/eks-001"));
  await opened;
  await fromOldRelease(page);
  await answer(page, "3");
  await auth.db.query(
    "update session set expires_at = now() - interval '1 day' where user_id = $1",
    [userId],
  );
  await context.clearCookies({ name: "better-auth.session_data" });
  const checked = page.waitForResponse(isAction);
  await check.click();
  expect((await checked).headers()).not.toHaveProperty("x-action-revalidated");
  await expect(page.getByText(updated)).toBeVisible();
  expect(await sessionToken()).toBe(token);

  await page.unrouteAll();
  await page.reload();
  await expect.poll(sessionToken).toBeUndefined();
  await expect(page.locator("input[name=answer]")).toHaveValue("3");
  await check.click();
  await expect(page.getByText("Nije tačno", { exact: true })).toBeVisible();
});

test("a report from a page of an old release asks for a reload", async ({
  page,
}) => {
  await fromOldRelease(page);
  await page.goto(at("/bank/eks-001"));
  await hydrated(page);
  await page.getByText("Prijavi grešku u zadatku").click();
  await page.getByRole("button", { name: "Pošalji" }).click();
  await expect(page.getByText(updated)).toBeVisible();
});

test("analytics cannot be turned off on a page of an old release", async ({
  page,
}) => {
  const turnOff = page.getByRole("button", { name: "Isključi analitiku" });
  await fromOldRelease(page);
  await page.goto("/privacy");
  await turnOff.click();
  await expect(page.getByText(updated)).toBeVisible();
  await expect(turnOff).toBeVisible();

  await page.unrouteAll();
  await page.reload();
  await turnOff.click();
  await expect(
    page.getByRole("button", { name: "Uključi analitiku" }),
  ).toBeVisible();
  await expect(page.getByText(updated)).toBeHidden();
});

const setZone = (db: Client, profileId: string, zone: string) =>
  db.query("update task_sessions set tz = $2 where profile_id = $1", [
    profileId,
    zone,
  ]);

const breakReads = (db: Client, profileId: string) =>
  setZone(db, profileId, "Nowhere/Nothing");

const repairReads = (db: Client, profileId: string) =>
  setZone(db, profileId, "Europe/Belgrade");

const navigation = (page: Page) =>
  page.getByRole("navigation", { name: "Glavna navigacija" }).first();

const retry = (page: Page) =>
  page.getByRole("button", { name: "Pokušaj ponovo" });

test("a task works while the student's data cannot be read", async ({
  page,
  context,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await seedAttempt(auth.db, profileId, "eks-001", false, 1);
  await breakReads(auth.db, profileId);
  await page.goto(at("/bank/eks-001"));
  const rail = page.getByRole("complementary", { name: "Preporučeno" });
  await expect(rail.getByRole("alert")).toHaveText(unexpected);
  await expect(navigation(page)).toBeVisible();
  await expect(page.locator("article .katex").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Preskoči" })).toHaveAttribute(
    "href",
    at("/bank/topic/exponential-equations"),
  );
  await answer(page, "3");
  await context.setOffline(true);
  await expect(rail.getByRole("alert")).toContainText(offline);
  await retry(page).click();
  await context.setOffline(false);
  await expect(rail.getByRole("alert")).toHaveText(unexpected);
  await expect(page.locator("article .katex").first()).toBeVisible();
  await expect(page.locator("input[name=answer]")).toHaveValue("3");
  await page.getByRole("button", { name: "Proveri" }).click();
  await expect(page.getByText("Nije tačno", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Nagoveštaj" }).click();
  await expect(page.getByText("kvadrat od", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Rešenje" }).click();
  await expect(page.getByRole("heading", { name: "Rešenje" })).toBeVisible();

  await repairReads(auth.db, profileId);
  await retry(page).click();
  await expect(rail.locator("a[data-id=eks-001]")).toBeVisible();
  await expect(rail.getByRole("alert")).toBeHidden();
});

test("the exam home page lists the topics without the progress", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await seedAttempt(auth.db, profileId, "eks-001", false, 1);
  await breakReads(auth.db, profileId);
  await page.goto(at("/"));
  const map = page.locator("#topic-map");
  const topic = map.getByRole("link", {
    name: "Eksponencijalne jednačine i nejednačine",
  });
  await expect(page.getByText(unexpected)).toHaveCount(1);
  await expect(topic).toHaveAttribute(
    "href",
    at("/bank/topic/exponential-equations"),
  );
  await expect(map.getByRole("button")).toHaveCount(0);
  await expect(navigation(page)).toBeVisible();

  await repairReads(auth.db, profileId);
  await retry(page).click();
  await expect(map.getByText("Zagrevanje")).toHaveCount(2);
  await expect(topic).toHaveAttribute("href", /\/bank\/[\w-]+$/);
  await expect(page.getByText(unexpected)).toBeHidden();
});

test("the bank stays open while the student's data cannot be read", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await seedAttempt(auth.db, profileId, "eks-001", false, 10);
  await breakReads(auth.db, profileId);
  await page.goto(at("/bank/topic/exponential-equations"));
  await hydrated(page);
  await expect(page.locator("article").first()).toBeVisible();
  await expect(page.getByText(unexpected)).toBeHidden();
  await page.getByRole("button", { name: "Preporučeno" }).click();
  await expect(page).toHaveURL(/\/bank\/[\w-]+$/);
  await expect(page.locator("article .katex").first()).toBeVisible();
  await page
    .getByRole("combobox", { name: "Tema", exact: true })
    .selectOption({ label: "Logaritmi" });
  await expect(
    page.locator("article").getByText("Logaritmi", { exact: true }),
  ).toBeVisible();

  await page.goto(at("/bank/topic/exponential-equations?status=wrong"));
  await expect(page.getByText(unexpected)).toBeVisible();
  await expect(page.locator("article")).toHaveCount(0);
  await repairReads(auth.db, profileId);
  await retry(page).click();
  await expect(page.locator("article")).toHaveCount(1);
});

test("a similar task opens while the student's data cannot be read", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await seedAttempt(auth.db, profileId, "eks-001", false, 10);
  await breakReads(auth.db, profileId);
  await page.goto(at("/bank/similar/eks-001"));
  await expect(page).toHaveURL(/\/bank\/[\w-]+$/);
  expect(page.url()).not.toMatch(/eks-001$/);
  await expect(page.locator("article .katex").first()).toBeVisible();
  await expect(
    page
      .locator("article")
      .getByText("Eksponencijalne jednačine i nejednačine", { exact: true }),
  ).toBeVisible();
});

test("the header offers no sign-in while the session cannot be read", async ({
  page,
  context,
  auth,
}) => {
  const session = "**/api/auth/get-session*";
  const header = page.getByRole("banner");
  await auth.signIn();
  await page.route(session, (route) => route.fulfill({ status: 500 }));
  await page.goto(at("/"), { waitUntil: "networkidle" });
  await expect(header.locator("[data-slot=skeleton]")).toBeVisible();
  await expect(header.getByRole("button", { name: "Prijavi se" })).toHaveCount(
    0,
  );

  await page.unroute(session);
  await context.setOffline(true);
  await context.setOffline(false);
  await expect(header.getByRole("button", { name: "Nalog" })).toBeVisible();
});

test("the statistics load again after an error", async ({ page, auth }) => {
  const { profileId } = await auth.signIn();
  await seedAttempt(auth.db, profileId, "eks-001", true, 1);
  await breakReads(auth.db, profileId);
  await page.goto(at("/stats"));
  await expect(page.getByText(unexpected)).toBeVisible();
  await expect(navigation(page)).toBeVisible();
  await repairReads(auth.db, profileId);
  await retry(page).click();
  await expect(page.getByText(unexpected)).toBeHidden();
  await expect(page.locator("main h2").first()).toBeVisible();
});

test("a test opens from the browser when its draft cannot be read", async ({
  page,
  auth,
}) => {
  const field = page.locator("input[name=answer]").first();
  const { profileId } = await auth.signIn();
  const drafts = async () =>
    (
      await auth.db.query(
        "select draft -> 'answers' -> 0 -> 0 as answer from test_sessions where profile_id = $1",
        [profileId],
      )
    ).rows;
  const breakDraft = () =>
    auth.db.query(
      "update test_sessions set draft = '{}'::jsonb where profile_id = $1",
      [profileId],
    );
  await page.goto(at("/variants/ftn-p1-2025"));
  await page.getByRole("timer").waitFor();
  await answer(page, "2");
  await expect.poll(drafts).toEqual([{ answer: "2" }]);
  await breakDraft();
  await page.reload();
  await expect(field).toHaveValue("2");
  await expect(page.getByText(unexpected)).toBeHidden();
  await expect.poll(drafts).toEqual([{ answer: "2" }]);

  await breakDraft();
  await page.goto(at("/bank"));
  await page.evaluate(() => localStorage.clear());
  await page.goto(at("/variants/ftn-p1-2025"));
  await expect(page.getByText(unexpected)).toBeVisible();
  await expect(retry(page)).toBeVisible();
  await expect(page.getByRole("timer")).toBeHidden();
  await page.setViewportSize({ width: 360, height: 780 });
  await expect(page.getByRole("link", { name: "Nazad" })).toBeVisible();
});

test("an untouched copy does not hide a draft that cannot be read", async ({
  page,
  auth,
}) => {
  const link = at("/variants/set-eks-001");
  const { profileId } = await auth.signIn();
  await page.goto(link);
  await page.getByRole("timer").waitFor();
  await page.goto(at("/bank"));
  await auth.db.query(
    `insert into test_sessions (id, profile_id, exam_id, kind, variant_id, task_ids, started_at, draft)
     values (gen_random_uuid(), $1, 'ftn-p1', 'custom', 'set-eks-001', '{eks-001}', now(), '{}')`,
    [profileId],
  );
  await page.goto(link);
  await expect(page.getByText(unexpected)).toBeVisible();
  await expect(page.getByRole("timer")).toBeHidden();

  await auth.db.query(
    "update test_sessions set draft = $2 where profile_id = $1",
    [profileId, { answers: [["7"]], visits: [] }],
  );
  await retry(page).click();
  await expect(page.locator("input[name=answer]")).toHaveValue("7");
  await expect(page.getByText(unexpected)).toBeHidden();
});

test("a composed test opens from its address when its code cannot be read", async ({
  page,
  auth,
}) => {
  const taskIds = ["kb-003", "log-001", "eks-003"];
  const link = at(`/variants/set-${taskIds.join(".")}`);
  const field = page.locator("input[name=answer]").first();
  await auth.db.query(
    "insert into sets (id, task_ids) overriding system value values (-1, $1)",
    [taskIds],
  );
  try {
    await page.goto(link);
    await page.getByRole("timer").waitFor();
    await answer(page, "2");
    await page.reload();
    await expect(field).toHaveValue("2");
    await expect(navigation(page)).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(link);
  } finally {
    await auth.db.query("delete from sets where id = -1");
  }
});

test("the navigation stays when a composed test cannot be read", async ({
  page,
  auth,
}) => {
  const legacy = randomBytes(12).toString("base64url").slice(0, 16);
  await auth.db.query(
    "insert into sets (id, code, task_ids) overriding system value values (-2, $1, $2)",
    [legacy, ["kb-003", "log-001"]],
  );
  try {
    await page.goto(at(`/v/${legacy}`));
    await expect(
      page.getByRole("heading", { name: "Nešto nije u redu" }),
    ).toBeVisible();
    await expect(navigation(page)).toBeVisible();
    await auth.db.query("update sets set id = default where code = $1", [
      legacy,
    ]);
    await retry(page).click();
    await expect(page.getByRole("timer")).toBeVisible();
  } finally {
    await auth.db.query("delete from sets where code = $1", [legacy]);
  }
});

async function scriptsOf(request: APIRequestContext, path: string) {
  const html = await (await request.get(path)).text();
  return Array.from(
    html.matchAll(/<script[^>]* src="[^"]*(\/chunks\/[^"?]+)/g),
    ([, file = ""]) => file,
  );
}

for (const [path, other] of [
  ["/", at("/bank/eks-001")],
  [at("/bank/eks-001"), "/"],
  [at("/variants/ftn-p1-2025"), "/"],
] as const)
  for (const script of ["a shared script", "its own script"])
    test(`${path} asks for a reload when ${script} does not load`, async ({
      page,
      request: http,
    }) => {
      const notice = page.getByText(incomplete);
      const others = await scriptsOf(http, other);
      const [shared, own] = partition(await scriptsOf(http, path), (file) =>
        others.includes(file),
      );
      const [blocked = ""] = script === "a shared script" ? shared : own;
      expect(blocked).not.toBe("");
      await page.route(`**${blocked}*`, (route) => route.abort());
      await page.goto(path);
      await expect(notice).toBeVisible({ timeout: 15_000 });
      await page.emulateMedia({ media: "print" });
      await expect(notice).toBeHidden();
      await page.emulateMedia({ media: null });
      await page.unrouteAll();
      await page.getByRole("link", { name: "Osveži", exact: true }).click();
      await expect(notice).toHaveCount(0);
    });

for (const recovers of [true, false])
  test(`a page whose code is lost ${recovers ? "opens when the connection returns" : "asks for a reload and makes no loop"}`, async ({
    page,
    request: http,
  }) => {
    const from = at("/bank/eks-001");
    const known = await scriptsOf(http, from);
    const [lost = ""] = (await scriptsOf(http, at("/variants"))).filter(
      (file) => !known.includes(file),
    );
    expect(lost).not.toBe("");
    let loads = 0;
    page.on("request", (request) => {
      if (request.isNavigationRequest()) loads += 1;
    });
    await page.route(`**${lost}*`, (route) =>
      recovers && loads > 1 ? route.continue() : route.abort(),
    );
    await page.goto(from);
    await hydrated(page);
    await page
      .getByRole("navigation", { name: "Glavna navigacija" })
      .getByRole("link", { name: "Testovi" })
      .click();
    await expect.poll(() => loads).toBe(2);
    await expect(page).toHaveURL(at("/variants"));
    if (recovers)
      await expect(
        page
          .locator('a[href$="/variants/ftn-p1-2025"]')
          .filter({ visible: true }),
      ).toHaveCount(1);
    else
      await expect(page.getByText(incomplete)).toBeVisible({
        timeout: 15 * secondMs,
      });
    await page.waitForTimeout(2 * secondMs);
    expect(loads).toBe(2);
  });

test("a page whose scripts are slow does not ask for a reload", async ({
  page,
}) => {
  const notice = page.getByText(incomplete);
  const { promise, resolve } = Promise.withResolvers<void>();
  let held: string | undefined;
  await page.route(chunks, async (route, request) => {
    held ??= request.url();
    if (request.url() === held) await promise;
    return route.fallback();
  });
  await page.goto(at("/variants/ftn-p1-2025"), { waitUntil: "commit" });
  await expect(notice).toHaveCount(1);
  await page.waitForTimeout(7_000);
  await expect(notice).toBeHidden();
  resolve();
  await page.getByRole("timer").waitFor();
  await expect(notice).toHaveCount(0);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("a test page says that it did not load", async ({ page }) => {
    await page.goto(at("/variants/ftn-p1-2025"));
    await expect(page.getByText(incomplete)).toBeVisible();
    await page.emulateMedia({ media: "print" });
    await expect(page.getByText(incomplete)).toBeHidden();
  });
});

const translate = (page: Page) =>
  page.locator("main").evaluate((main) => {
    const texts: Text[] = [];
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) texts.push(walker.currentNode as Text);
    for (const text of texts) {
      if (!text.data.trim()) continue;
      if (text.parentElement?.closest("math-field, script, style")) continue;
      const font = document.createElement("font");
      text.replaceWith(font);
      font.append(text);
    }
  });

for (const [name, status] of [
  ["Rezultat", "Prikazan rezultat"],
  ["Rešenje", "Rešenje otvoreno"],
] as const)
  test(`${name} opens on a translated page after a wrong answer`, async ({
    page,
    errors,
  }) => {
    await page.goto(at("/bank/eks-001"));
    await answer(page, "3");
    await page.getByRole("button", { name: "Proveri" }).click();
    await expect(page.getByText("Nije tačno", { exact: true })).toBeVisible();
    await translate(page);
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.locator("form > [role=status]")).toHaveText(status);
    expect(errors).toEqual([]);
  });

test("a translated test names the open task above its statement", async ({
  page,
  errors,
}) => {
  await page.goto(at("/variants/ftn-p1-2025"));
  await page.getByRole("timer").waitFor();
  await answer(page, "2");
  const line = page.locator("main article").getByRole("heading", { level: 2 });
  await expect(line).toHaveText(/^Zadatak 1/);
  await translate(page);
  await page.getByRole("button", { name: "Sledeći zadatak" }).click();
  await expect(line).toHaveText(/^Zadatak 2/);
  expect(errors).toEqual([]);
});
