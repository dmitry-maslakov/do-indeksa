import { createHash, createHmac, randomInt, randomUUID } from "node:crypto";
import {
  type BrowserContext,
  test as base,
  expect,
  type Page,
} from "@playwright/test";
import { allTasks } from "content-collections";
import { retry } from "es-toolkit";
import { Client, DatabaseError } from "pg";
import { adoptGuestCookie, profileCookie } from "../src/lib/cookies";
import { check } from "./answer-field";

export { expect } from "@playwright/test";

const { DATABASE_URL, BETTER_AUTH_SECRET = "" } = process.env;

const exam = "/ftn/p1";

const outside = /^\/(privacy|terms|ftn)(\/|$)/;

export function at(path: string) {
  const [, locale = "", rest = "/"] =
    /^(\/(?:ru|en))?(\/.*)?$/.exec(path) ?? [];
  if (outside.test(rest)) return path;
  return `${locale}${rest === "/" ? exam : `${exam}${rest}`}`;
}

export interface Row {
  name: string;
  source: string;
  aid: string;
  profile_id: string;
  route: string;
  locale: string;
  bot: boolean;
  utm_source: string;
  utm_campaign: string;
  props: Record<string, unknown>;
}

interface Auth {
  db: Client;
  signIn: (age?: number) => Promise<{ userId: string; profileId: string }>;
}

const isDeadlock = (error: unknown) =>
  error instanceof DatabaseError && error.code === "40P01";

const clientIp = () =>
  ["10", ...Array.from({ length: 3 }, () => randomInt(256))].join(".");

export const test = base.extend<{ auth: Auth; errors: string[] }>({
  extraHTTPHeaders: async ({ extraHTTPHeaders }, use) =>
    use({ ...extraHTTPHeaders, "cf-connecting-ip": clientIp() }),
  errors: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(e.message));
    await use(errors);
  },
  auth: async ({ context }, use) => {
    if (process.env.CI && (!DATABASE_URL || !BETTER_AUTH_SECRET))
      throw new Error(
        "the auth fixture needs DATABASE_URL and BETTER_AUTH_SECRET",
      );
    test.skip(!DATABASE_URL || !BETTER_AUTH_SECRET, "needs the database");
    const db = new Client({ connectionString: DATABASE_URL });
    await db.connect();
    const users: string[] = [];

    await use({
      db,
      signIn: async (age = 0) => {
        const userId = randomUUID();
        const token = randomUUID();
        users.push(userId);
        await db.query(
          `insert into "user" (id, name, email) values ($1, 'Test', $1 || '@example.test')`,
          [userId],
        );
        await db.query(
          `insert into session (id, token, user_id, created_at, updated_at, expires_at)
           values ($1, $2, $3, $4, now(), now() + interval '1 day')`,
          [randomUUID(), token, userId, new Date(Date.now() - age)],
        );
        const { rows } = await db.query(
          `insert into profiles (user_id) values ($1) returning id`,
          [userId],
        );
        const signature = createHmac("sha256", BETTER_AUTH_SECRET)
          .update(token)
          .digest("base64");
        const url = test.info().project.use.baseURL;
        const guest = await guestToken(context);
        await context.addCookies([
          {
            name: "better-auth.session_token",
            value: encodeURIComponent(`${token}.${signature}`),
            url,
          },
          ...(guest ? [{ name: adoptGuestCookie, value: "1", url }] : []),
        ]);
        return { userId, profileId: rows[0].id };
      },
    });

    await Promise.all(context.pages().map((page) => page.close()));
    await retry(
      () => db.query(`delete from "user" where id = any($1)`, [users]),
      { retries: 5, delay: 200, shouldRetry: isDeadlock },
    );
    await db.end();
  },
});

export const cookieOf = async (context: BrowserContext, name: string) =>
  (await context.cookies()).find((cookie) => cookie.name === name)?.value;

export const guestToken = (context: BrowserContext) =>
  cookieOf(context, profileCookie);

export async function guestProfileId(context: BrowserContext, db: Client) {
  const token = await guestToken(context);
  const { rows } = await db.query(
    "select id from profiles where token_hash = $1",
    [createHash("sha256").update(String(token)).digest("base64url")],
  );
  return rows[0]?.id;
}

export async function holdActions(
  page: Page,
  matches: (body: string) => boolean = () => true,
) {
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route("**", async (route) => {
    const request = route.request();
    if ("next-action" in request.headers() && matches(request.postData() ?? ""))
      await promise;
    return route.fallback();
  });
  return resolve;
}

export const fromOldRelease = (page: Page) =>
  page.route("**", (route, request) =>
    request.headers()["next-action"]
      ? route.continue({
          headers: { ...request.headers(), "x-deployment-id": "old" },
        })
      : route.fallback(),
  );

export async function failFirstReveal(page: Page) {
  const reveals = { sent: 0 };
  await page.route("**", (route, request) => {
    if (!request.postData()?.includes('"part":')) return route.fallback();
    reveals.sent += 1;
    return reveals.sent === 1
      ? route.fulfill({ status: 500 })
      : route.fallback();
  });
  return reveals;
}

export async function loseFirstReply(page: Page, field: string) {
  let isLost = false;
  await page.route("**", async (route, request) => {
    if (isLost || !request.postData()?.includes(`"${field}":`))
      return route.fallback();
    isLost = true;
    await route.fetch({ maxRedirects: 0 });
  });
}

const taskOf = new Map(allTasks.map((t) => [t.id, t]));

export function seedAttempt(
  db: Client,
  profileId: string,
  taskId: string,
  correct: boolean,
  hoursAgo = 0,
  afterShown = false,
) {
  const task = taskOf.get(taskId);
  if (!task) throw new Error(`unknown task ${taskId}`);
  return db.query(
    `with session as (
       insert into task_sessions (profile_id, task_id, kind, started_at, last_seen_at)
       values ($1, $2, 'first', now() - $4::int * interval '1 hour' - interval '1 second',
         now() - $4::int * interval '1 hour')
       returning id
     )
     insert into attempts (profile_id, task_id, session_id, answers, outcomes, correct,
       difficulty, key_rev, checker, created_at, after_shown)
     select $1, $2, id, '{1}', array[case when $3 then 'right' else 'wrong' end]::part_outcome[], $3,
       $5, $6, 1, now() - $4::int * interval '1 hour', $7
     from session`,
    [
      profileId,
      taskId,
      correct,
      hoursAgo,
      task.difficulty,
      task.keyRev,
      afterShown,
    ],
  );
}

export function seedReveal(
  db: Client,
  profileId: string,
  taskId: string,
  part: "answer" | "solution",
  hoursAgo = 0,
) {
  return db.query(
    `with session as (
       insert into task_sessions (profile_id, task_id, kind, started_at, last_seen_at)
       values ($1, $2, 'first', now() - $4::int * interval '1 hour' - interval '11 minutes',
         now() - $4::int * interval '1 hour' - interval '10 minutes')
       returning id
     )
     insert into reveals (profile_id, task_id, session_id, part, created_at)
     select $1, $2, id, $3::reveal_part, now() - $4::int * interval '1 hour' - interval '10 minutes'
     from session`,
    [profileId, taskId, part, hoursAgo],
  );
}

export function seedSkip(
  db: Client,
  profileId: string,
  taskId: string,
  hoursAgo = 0,
) {
  return db.query(
    `with session as (
       insert into task_sessions (profile_id, task_id, kind, started_at, last_seen_at)
       values ($1, $2, 'first', now() - $3::int * interval '1 hour' - interval '1 minute',
         now() - $3::int * interval '1 hour')
       returning id
     )
     insert into skips (profile_id, task_id, session_id, created_at)
     select $1, $2, id, now() - $3::int * interval '1 hour'
     from session`,
    [profileId, taskId, hoursAgo],
  );
}

export const mathReady = (page: Page) =>
  page.waitForFunction(() => customElements.get("math-field"));

export async function answer(page: Page, value: string, index = 0) {
  await mathReady(page);
  const field = page.locator("math-field").nth(index);
  await field.click();
  await field.pressSequentially(value);
  await page.evaluate(() => new Promise((sent) => setTimeout(sent)));
}

export async function solveTask(page: Page) {
  await page.goto(at("/bank/eks-001"));
  await answer(page, "2");
  await check(page);
  await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
}

export const taskSaved = (page: Page, taskId: string) =>
  page.waitForResponse((response) =>
    (response.request().postData() ?? "").includes(`"taskId":"${taskId}"`),
  );

export const overflow = (page: Page) =>
  page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    return scrollWidth - clientWidth;
  });

export const mathKeys = (page: Page) =>
  page.locator(".ML__keyboard.is-visible .MLK__layer.is-visible");

export const scrollToEnd = (page: Page) =>
  page.evaluate(() =>
    scrollTo({ top: document.body.scrollHeight, behavior: "instant" }),
  );

export async function finish(page: Page) {
  await page.getByRole("button", { name: /^Završi( test)?$/ }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Završi test" })
    .click();
}

export const noId = "00000000-0000-0000-0000-000000000000";

const recorder = process.env.ANALYTICS_CLICKHOUSE_URL;

export const needsRecorder = () =>
  test.skip(
    !recorder,
    "needs ANALYTICS_CLICKHOUSE_URL pointing at the recorder",
  );

export const rows = async (match: (row: Row) => boolean) =>
  ((await (await fetch(`${recorder}/rows`)).json()) as Row[]).filter(match);

export const aidOf = (page: Page) => cookieOf(page.context(), "aid");

export async function recorded(page: Page, name: string) {
  const aid = await aidOf(page);
  return rows((row) => row.aid === aid && row.name === name);
}

export const propsOf = async (page: Page, name: string) =>
  (await recorded(page, name)).map(({ props }) => props);

export const flush = (page: Page) =>
  page.evaluate(() => {
    dispatchEvent(new Event("pagehide"));
    document.dispatchEvent(new Event("visibilitychange"));
  });

export const hydrated = (page: Page) =>
  page.waitForFunction(() =>
    Array.from(
      document.querySelectorAll("main select, main input, main a"),
    ).every((field) =>
      Object.keys(field).some((key) => key.startsWith("__reactProps")),
    ),
  );
