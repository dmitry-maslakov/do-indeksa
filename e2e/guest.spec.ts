import { randomBytes } from "node:crypto";
import type { BrowserContext, Page } from "@playwright/test";
import type { Client } from "pg";
import { secondMs } from "@/lib/dates";
import { setCode } from "../src/features/variants/custom/set-code";
import {
  answer,
  at,
  expect,
  finish,
  guestProfileId,
  seedAttempt,
  test,
} from "./fixtures";

async function openSheet(page: Page, topic: RegExp) {
  const sheet = page.getByRole("dialog", { name: "Zadaci teme" });
  await expect(async () => {
    if (!(await sheet.isVisible()))
      await page.getByRole("button", { name: topic }).click();
    await expect(sheet).toBeVisible({ timeout: 1000 });
  }).toPass();
  return sheet;
}

test("a guest checks an answer", async ({ page }) => {
  await page.goto(at("/bank/eks-001"));
  await answer(page, "2");
  await page.getByRole("button", { name: "Proveri" }).click();
  await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
});

test("a guest finds a solved task in the bank after a reload", async ({
  page,
}) => {
  await page.goto(at("/bank/eks-001"));
  await answer(page, "2");
  await page.getByRole("button", { name: "Proveri" }).click();
  await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
  await page.reload();
  await page.goto(at("/bank?status=solved"));
  await expect(
    page.getByRole("main").locator('a[href$="/bank/eks-001"]').first(),
  ).toBeVisible();
});

async function solveFirst(page: Page) {
  await page.goto(at("/bank/eks-001"));
  await answer(page, "2");
  await page.getByRole("button", { name: "Proveri" }).click();
  await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
}

async function solveAgain(page: Page, db: Client, profileId: string) {
  await db.query(
    "update attempts set created_at = created_at - interval '2 hours' where profile_id = $1",
    [profileId],
  );
  await solveFirst(page);
}

test("a guest with five solved tasks is offered to save them once a visit", async ({
  page,
  context,
  auth,
}) => {
  const strip = page.getByRole("region", { name: "Sačuvaj napredak" });
  await solveFirst(page);
  await expect(strip).toHaveCount(0);

  const profileId = await guestProfileId(context, auth.db);
  for (const taskId of ["eks-002", "kb-003", "log-001", "trig-001"])
    await seedAttempt(auth.db, profileId, taskId, true);

  await solveAgain(page, auth.db, profileId);
  await expect(strip).toContainText(
    "5 rešenih zadataka je samo na ovom uređaju",
  );
  await strip.getByRole("button", { name: "Zatvori" }).click();
  await expect(strip).toBeHidden();
  await solveAgain(page, auth.db, profileId);
  await expect(strip).toHaveCount(0);

  const next = await context.newPage();
  await solveAgain(next, auth.db, profileId);
  await expect(
    next.getByRole("region", { name: "Sačuvaj napredak" }),
  ).toBeVisible();
});

test("a guest who edits a right answer during its check is offered to save it", async ({
  page,
  context,
  auth,
}) => {
  await page.goto(at("/bank/eks-001"));
  await expect.poll(() => profileCookie(context)).toBe(true);
  const profileId = await guestProfileId(context, auth.db);
  for (const taskId of ["eks-002", "kb-003", "log-001", "trig-001"])
    await seedAttempt(auth.db, profileId, taskId, true);
  await page.reload();
  await answer(page, "2");
  await page.route(/\/bank\/eks-001/, async (route) => {
    if (route.request().headers()["next-action"])
      await new Promise((resolve) => setTimeout(resolve, secondMs));
    return route.continue();
  });
  await page.getByRole("button", { name: "Proveri" }).click();
  await page.locator("math-field").first().pressSequentially("3");
  await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Sačuvaj napredak" }),
  ).toBeVisible();
});

const oneTapScript = `
  window.oneTap = {};
  window.google = {
    accounts: {
      id: {
        initialize: ({ callback }) => { window.oneTap.accept = callback; },
        prompt() {},
        cancel: () => { window.oneTap.closed = true; },
      },
    },
  };
`;

async function returnOnAnotherDay(page: Page, db: Client) {
  const prompts: string[] = [];
  const context = page.context();
  await context.route("https://accounts.google.com/gsi/client", (route) => {
    prompts.push(new URL(page.url()).pathname);
    return route.fulfill({
      contentType: "text/javascript",
      body: oneTapScript,
    });
  });
  await solveFirst(page);
  const profileId = await guestProfileId(context, db);
  for (const taskId of ["eks-002", "kb-003", "log-001", "trig-001"])
    await seedAttempt(db, profileId, taskId, true, 30);
  return prompts;
}

test("a guest back on another day with five solved tasks gets Google One Tap", async ({
  page,
  auth,
}) => {
  const prompts = await returnOnAnotherDay(page, auth.db);

  await page.goto(at("/bank/eks-001"));
  await expect(
    page.getByRole("link", { name: "Sledeći zadatak" }),
  ).toBeVisible();
  await page.goto("/");
  await expect.poll(() => prompts).toEqual([at("/")]);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Mapa tema" })).toBeVisible();
  expect(prompts).toEqual([at("/")]);
});

test("Google One Tap keeps a guest on the page where it is accepted", async ({
  page,
  auth,
}) => {
  await returnOnAnotherDay(page, auth.db);
  await page.route("**/api/auth/one-tap/callback", (route) =>
    route.fulfill({ json: {} }),
  );
  const accept = async () => {
    const url = page.url();
    const loaded = page.waitForEvent("load");
    await page.evaluate("oneTap.accept({ credential: 'x' })");
    await loaded;
    await expect(page).toHaveURL(url);
  };

  await page.goto(at("/"));
  await page.waitForFunction("window.oneTap?.accept");
  const nav = page.getByRole("navigation", { name: "Glavna navigacija" });
  await nav.getByRole("link", { name: "Testovi" }).click();
  await expect(page).toHaveURL(at("/variants"));
  await page.waitForFunction("oneTap.closed");

  const variant = at("/variants/ftn-p1-2025");
  await page.locator(`main a[href="${variant}"]`).first().click();
  await page.getByRole("timer").waitFor();
  await answer(page, "2");
  await accept();
  await expect(page).toHaveURL(variant);
  await expect(page.locator("math-field").first()).toHaveJSProperty(
    "value",
    "2",
  );

  await page.evaluate(() => sessionStorage.clear());
  await page.goto(at("/"));
  await page.waitForFunction("window.oneTap?.accept");
  await accept();
});

test("a guest practices and takes a test with browser storage blocked", async ({
  page,
  context,
  auth,
  errors,
}) => {
  const prompts: string[] = [];
  await context.route("https://accounts.google.com/gsi/client", (route) => {
    prompts.push(route.request().url());
    return route.abort();
  });
  await page.addInitScript(() => {
    for (const name of ["localStorage", "sessionStorage"])
      Object.defineProperty(window, name, {
        get() {
          throw new DOMException("blocked", "SecurityError");
        },
      });
  });
  await solveFirst(page);
  const profileId = await guestProfileId(context, auth.db);
  for (const taskId of ["eks-002", "kb-003", "log-001", "trig-001"])
    await seedAttempt(auth.db, profileId, taskId, true, 30);

  await page.goto(at("/"));
  await expect(page.getByRole("heading", { name: "Mapa tema" })).toBeVisible();
  await page.goto(at("/bank?level=easy"));
  await expect(page.locator("main article a").first()).toBeVisible();
  await solveAgain(page, auth.db, profileId);
  await expect(
    page.getByRole("region", { name: "Sačuvaj napredak" }),
  ).toHaveCount(0);

  await page.goto(at("/variants/ftn-p1-2025"));
  await page.getByRole("timer").waitFor();
  await answer(page, "2");
  await finish(page);
  await expect(page).toHaveURL(/\/review\/[0-9a-f]{8}$/);
  expect(prompts).toEqual([]);
  expect(errors).toEqual([]);
});

const profileCookie = async (context: BrowserContext) =>
  (await context.cookies()).some((c) => c.name === "__Host-profile");

test("a task seen before comes after the ones not seen yet", async ({
  page,
  context,
}) => {
  const start = at("/bank/start/exponential-equations");
  await page.goto(start);
  await expect(page).toHaveURL(/\/bank\/(?!start\/)[\w-]+$/);
  const seen = page.url();
  await expect.poll(() => profileCookie(context)).toBe(true);
  await page.goto(start);
  await expect(page).toHaveURL(/\/bank\/(?!start\/)[\w-]+$/);
  expect(page.url()).not.toBe(seen);
});

test("a skipped task stays in the visit before the current one", async ({
  page,
  context,
}) => {
  await page.goto(at("/bank/start/exponential-equations"));
  await expect(page).toHaveURL(/\/bank\/(?!start\/)[\w-]+$/);
  const skipped = new URL(page.url()).pathname;
  await expect.poll(() => profileCookie(context)).toBe(true);
  await page.getByRole("link", { name: "Preskoči" }).click();
  await expect(page).not.toHaveURL(skipped);
  const current = new URL(page.url()).pathname;
  const rail = page
    .getByRole("complementary")
    .locator(`a[href^='${at("/bank/")}']:not(nav a)`);
  const order = () =>
    rail.evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  await expect.poll(order).toContain(current);
  const links = await order();
  expect(links).toContain(skipped);
  expect(links.indexOf(skipped)).toBeLessThan(links.indexOf(current));
});

test("a task page shown again from history keeps the newest queue", async ({
  page,
  context,
  auth,
}) => {
  await page.goto(at("/bank/log-001"));
  await page
    .getByRole("complementary")
    .getByLabel("Tema")
    .selectOption({ label: "Eksponencijalne jednačine i nejednačine" });
  await expect(page).toHaveURL(/\/bank\/(?!log-001$)[\w-]+$/);
  const first = new URL(page.url()).pathname;
  await expect(
    page
      .getByRole("complementary")
      .locator(`a[aria-current=page][data-id="${first.split("/").at(-1)}"]`),
  ).toBeVisible();
  const skip = page.getByRole("link", { name: "Preskoči" });
  const next = (await skip.getAttribute("href")) ?? "";
  await skip.click();
  await expect(page).toHaveURL(next);
  await expect(skip).not.toHaveAttribute("href", next);
  const upcoming = (await skip.getAttribute("href")) ?? "";
  const opened = `select 1 from task_sessions where profile_id = $1 and task_id = $2`;
  await expect
    .poll(
      async () =>
        (
          await auth.db.query(opened, [
            await guestProfileId(context, auth.db),
            next.split("/").at(-1),
          ])
        ).rowCount,
    )
    .toBe(1);
  await page.goBack();
  await expect(page).toHaveURL(first);
  await page.waitForTimeout(secondMs / 2);
  await expect(skip).toHaveAttribute("href", upcoming);
});

test("browsing without a task creates no profile", async ({
  page,
  context,
}) => {
  for (const path of ["/", "/bank", "/variants", "/theory"]) {
    await page.goto(at(path));
    await expect(page.getByRole("main")).toBeVisible();
  }
  expect(await profileCookie(context)).toBe(false);
});

test.describe("a crawler", () => {
  test.use({
    userAgent:
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  });

  test("opens a task without getting a profile", async ({ page, context }) => {
    await page.goto(at("/bank/eks-001"));
    await expect(page.getByRole("button", { name: "Proveri" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await profileCookie(context)).toBe(false);
  });
});

test("a guest opens the solution and moves on", async ({ page }) => {
  await page.goto(at("/bank/eks-001"));
  const skip = page.getByRole("link", { name: "Preskoči" });
  const next = await skip.getAttribute("href");
  expect(next).toMatch(new RegExp(`^${at("/bank/")}[\\w-]+$`));
  await page.getByRole("button", { name: "Rešenje" }).click();
  await expect(page.getByRole("heading", { name: "Rešenje" })).toBeVisible();
  await expect(skip).toBeHidden();
  await page.getByRole("link", { name: "Sledeći zadatak" }).click();
  await expect(page).toHaveURL(next ?? "");
});

test("a guest switches topics from the sheet", { tag: "@mobile" }, async ({
  page,
}) => {
  await page.goto(at("/bank/eks-001"));
  const sheet = await openSheet(page, /Eksponencijalne/);
  await expect(sheet.getByRole("link", { name: "Svi zadaci" })).toHaveAttribute(
    "href",
    /\/bank\/topic\/exponential-equations$/,
  );
  await expect(
    sheet
      .locator('a[href$="/bank/eks-001"]')
      .filter({ hasNotText: "Preporučeno" }),
  ).toBeVisible();
  await sheet.getByLabel("Tema").selectOption("logarithms");
  await expect(page).toHaveURL(/\/bank\/(?!start\/)[\w-]+$/);
  await expect(sheet).toBeHidden();
  await openSheet(page, /Logaritmi/);
  await expect(sheet.getByLabel("Tema")).toHaveValue("logarithms");
});

test("the sheet opens with the list already in place", {
  tag: "@mobile",
}, async ({ page }) => {
  await page.goto(at("/bank/eks-001"));
  await page
    .locator(`aside a[href^='${at("/bank/")}']:not(nav a)`)
    .first()
    .waitFor({ state: "attached" });
  const sheet = await openSheet(page, /Eksponencijalne/);
  await expect(sheet.locator("[aria-current=page]:not(nav a)")).toBeVisible();
  await expect(sheet.locator("[data-slot=skeleton]")).toHaveCount(0);
});

test("a guest finishes a test", { tag: "@mobile" }, async ({ page }) => {
  const bar = page.getByRole("navigation", { name: "Glavna navigacija" });
  await page.goto(at("/variants/ftn-p1-2025"));
  await page.getByRole("timer").waitFor();
  await expect(bar).toBeHidden();
  await page.reload();
  await page.getByRole("timer").waitFor();
  await expect(bar).toBeHidden();
  await finish(page);
  await expect(page).toHaveURL(/\/review\/[0-9a-f]{8}$/);
  await expect(bar).toBeVisible();
  await page.getByText("Ovo je procena — kako bodujemo?").click();
  await expect(
    page.getByText("ovo procena, a ne zvaničan rezultat", { exact: false }),
  ).toBeVisible();
});

test("a guest keeps typing while the first answer of a test is saved", async ({
  page,
  context,
  auth,
}) => {
  const variant = at("/variants/ftn-p1-2025");
  const typed = Promise.withResolvers<void>();
  await page.route(`**${variant}`, async (route) => {
    if (route.request().method() === "POST") await typed.promise;
    await route.continue();
  });
  await page.goto(variant);
  const save = page.waitForRequest(
    (r) => r.method() === "POST" && r.url().endsWith(variant),
  );
  await answer(page, "2");
  const saved = (await save).response();
  const field = page.locator("math-field").first();
  await field.pressSequentially("3");
  typed.resolve();
  await saved;
  await expect
    .poll(async () => {
      const { rows } = await auth.db.query(
        "select draft -> 'answers' -> 0 -> 0 as answer from test_sessions where profile_id = $1",
        [await guestProfileId(context, auth.db)],
      );
      return rows.map((row) => row.answer);
    })
    .toEqual(["23"]);
  await expect(page.getByText("Zadatak 1 · 6 bodova")).toBeVisible();
  await expect(field).toHaveJSProperty("value", "23");
});

const composer = (page: Page) =>
  page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Sastavi svoj test" }) });

test("a guest composes a short test without a topic", async ({ page }) => {
  await page.goto(at("/variants"));
  const card = composer(page);
  const topic = card.getByRole("button", { name: "Logaritmi" });
  await expect(topic).toHaveAttribute("aria-pressed", "true");
  await topic.click();
  await expect(topic).toHaveAttribute("aria-pressed", "false");
  await card.getByRole("button", { name: "5", exact: true }).click();
  await card.getByRole("button", { name: "Počni →" }).click();
  await expect(page).toHaveURL(/\/v\/[2-9A-HJKMNP-Z]{5}$/);
  await expect(page.getByText("Preostalo vreme")).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Zadaci" }).getByRole("button"),
  ).toHaveCount(5);
});

test("a second click on start composes no second test", async ({ page }) => {
  const list = at("/variants");
  const clicked = Promise.withResolvers<void>();
  let sent = 0;
  await page.route(`**${list}`, async (route) => {
    if (route.request().method() === "POST") {
      sent++;
      await clicked.promise;
    }
    await route.continue();
  });
  await page.goto(list);
  const start = composer(page).getByRole("button", { name: "Počni →" });
  await start.click();
  await expect(start).toBeDisabled();
  await start.dispatchEvent("click");
  clicked.resolve();
  await expect(page).toHaveURL(/\/v\/[2-9A-HJKMNP-Z]{5}$/);
  expect(sent).toBe(1);
  await page.goBack();
  await expect(start).toBeEnabled();
});

test("an old test link opens the test under its short code", async ({
  page,
  auth,
}) => {
  const legacy = randomBytes(12).toString("base64url").slice(0, 16);
  await auth.db.query("insert into sets (code, task_ids) values ($1, $2)", [
    legacy,
    ["kb-003", "log-001"],
  ]);
  try {
    await page.goto(at(`/v/${legacy}`));
    await expect(page).toHaveURL(/\/v\/[2-9A-HJKMNP-Z]{5}$/);
    const code = page.url().split("/").at(-1) ?? "";
    await expect(page.getByText(`Kod ${code}`)).toBeVisible();
    await page.goto(at(`/v/${code.toLowerCase()}`));
    await expect(page).toHaveURL(new RegExp(`/v/${code}$`));
  } finally {
    await auth.db.query("delete from sets where code = $1", [legacy]);
  }
});

test("a shared test shows its preview to messengers and stays out of search", async ({
  request,
  auth,
}) => {
  const { rows } = await auth.db.query(
    "insert into sets (task_ids) values ($1) returning id",
    [["log-001", "eks-003"]],
  );
  const [{ id }] = rows;
  try {
    const headers = { "user-agent": "facebookexternalhit/1.1" };
    const page = await request.get(at(`/v/${setCode(id)}`), { headers });
    expect(page.status()).toBe(200);
    const html = await page.text();
    for (const property of ["og:title", "og:description", "og:image"])
      expect(html).toMatch(
        new RegExp(`<meta property="${property}" content=".`),
      );
    expect(html).toContain('<meta name="robots" content="noindex"');
  } finally {
    await auth.db.query("delete from sets where id = $1", [id]);
  }
});

test("a test link without a code opens the test and saves no set", async ({
  page,
  auth,
}) => {
  const taskIds = ["kb-003", "log-001", "eks-002"];
  const link = at(`/variants/set-${taskIds.join(".")}`);
  const saved = async () => {
    const { rows } = await auth.db.query(
      "select id from sets where task_ids = $1",
      [taskIds],
    );
    return rows.length;
  };
  expect(await saved()).toBe(0);
  await page.goto(link);
  await expect(page.getByRole("timer")).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(link);
  expect(await saved()).toBe(0);
  try {
    await auth.db.query("insert into sets (task_ids) values ($1)", [taskIds]);
    await page.goto(link);
    await expect(page).toHaveURL(/\/v\/[2-9A-HJKMNP-Z]{5}$/);
    await expect(page.getByRole("timer")).toBeVisible();
  } finally {
    await auth.db.query("delete from sets where task_ids = $1", [taskIds]);
  }
});

test("a guest cannot compose a test without topics", async ({ page }) => {
  await page.goto(at("/variants"));
  const card = composer(page);
  const all = card.getByRole("button", { name: "Sve teme" });
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await expect(
    card.getByRole("button", { name: "Samo slabije teme" }),
  ).toHaveCount(0);
  const topics = card.locator("button[title]");
  for (const topic of await topics.all()) await topic.click();
  await expect(card.getByRole("button", { name: "Počni →" })).toBeDisabled();
  await all.click();
  await expect(topics.and(page.locator('[aria-pressed="true"]'))).toHaveCount(
    await topics.count(),
  );
  await expect(card.getByRole("button", { name: "Počni →" })).toBeEnabled();
});

test("a guest signs in straight with google", async ({ page }) => {
  const clicked = Promise.withResolvers<void>();
  await page.route("**/api/auth/sign-in/social", async (route) => {
    await clicked.promise;
    await route.abort();
  });
  await page.goto(at("/bank/eks-001"));

  const fromHeader = page.waitForRequest("**/api/auth/sign-in/social");
  const signIn = page
    .getByRole("banner")
    .getByRole("button", { name: "Prijavi se" });
  await signIn.click();
  expect((await fromHeader).postDataJSON().additionalData).toEqual({
    from: "header",
  });
  await expect(signIn).toBeDisabled();
  clicked.resolve();
  await expect(page.getByText("Nešto nije uspelo.")).toBeVisible();
  await expect(signIn).toBeEnabled();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);

  await page
    .getByRole("contentinfo")
    .getByRole("link", { name: "Politika privatnosti" })
    .click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(
    page.getByRole("heading", { name: "Politika privatnosti" }),
  ).toBeVisible();

  const direct = page.waitForRequest("**/api/auth/sign-in/social");
  await page
    .getByRole("main")
    .getByRole("button", { name: "Prijavi se preko Google-a" })
    .click();
  await direct;
});
