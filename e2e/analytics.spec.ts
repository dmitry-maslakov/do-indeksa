import { randomUUID } from "node:crypto";
import type { BrowserContext } from "@playwright/test";
import {
  answer,
  at,
  expect,
  flush,
  needsRecorder,
  noId,
  rows,
  test,
} from "./fixtures";

needsRecorder();

const visitOf = async (campaign: string) =>
  (await rows((row) => row.utm_campaign === campaign))
    .map(({ name }) => name)
    .filter((name) => name !== "web_vital")
    .toSorted();

const cookie = async (context: BrowserContext, name: string) =>
  (await context.cookies()).find((c) => c.name === name)?.value;

const anonymousOnPrivacy = async (name: string) =>
  (
    await rows(
      (row) =>
        row.name === name && row.route === "/privacy" && row.aid === noId,
    )
  ).length;

test("a first visit records the visit and the page", async ({ page }) => {
  const campaign = randomUUID();
  await page.goto(
    at(`/bank?utm_source=e2e&utm_campaign=${campaign}&fbclid=e2e`),
  );
  await expect
    .poll(() => visitOf(campaign))
    .toEqual(["page_view", "visit_started"]);
  const aid = await cookie(page.context(), "aid");
  const [visit] = await rows(
    (row) => row.utm_campaign === campaign && row.name === "visit_started",
  );
  expect(visit).toMatchObject({
    aid,
    route: "/bank",
    locale: "sr-Latn",
    props: { first_visit: true },
  });
  expect(visit?.props).not.toHaveProperty("in_app");
  await expect(page).toHaveURL(/\/bank$/);

  await page.getByRole("banner").getByRole("link", { name: "Teorija" }).click();
  await expect(page).toHaveURL(/\/theory$/);
  await flush(page);
  await expect
    .poll(async () =>
      (await rows((row) => row.aid === aid && row.route === "/theory")).map(
        ({ name, props }) => [name, props.nav],
      ),
    )
    .toContainEqual(["page_view", "push"]);
  await expect
    .poll(async () =>
      (await rows((row) => row.aid === aid && row.name === "web_vital")).map(
        ({ route }) => route,
      ),
    )
    .toContain("/bank");
});

const webView =
  "Mozilla/5.0 (Linux; Android 15; SM-A556B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/139.0.0.0 Mobile Safari/537.36";

const builtIn: { app: string; userAgent?: string; global?: string }[] = [
  {
    app: "instagram",
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22F76 Instagram 385.0.0.29.74",
  },
  { app: "viber", userAgent: `${webView} Viber/26.0.2.0` },
  { app: "other", userAgent: webView },
  { app: "telegram", global: "TelegramWebviewProxy" },
];

for (const { app, userAgent, global } of builtIn)
  test(`a visit in a built-in browser is marked ${app}`, async ({
    browser,
  }) => {
    const context = await browser.newContext({ userAgent });
    if (global)
      await context.addInitScript(
        (name) => Object.assign(window, { [name]: {} }),
        global,
      );
    const campaign = randomUUID();
    await (await context.newPage()).goto(at(`/bank?utm_campaign=${campaign}`));
    await expect
      .poll(async () => {
        const [visit] = await rows(
          (row) =>
            row.utm_campaign === campaign && row.name === "visit_started",
        );
        return visit?.props.in_app;
      })
      .toBe(app);
    await context.close();
  });

test("a missing page records error_shown", async ({ page }) => {
  await page.goto(at("/bank/nema-zadatka"));
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const aid = await cookie(page.context(), "aid");
  await expect
    .poll(async () => {
      await flush(page);
      return (await rows((row) => row.aid === aid)).map(({ name, props }) => [
        name,
        props.path,
      ]);
    })
    .toContainEqual(["error_shown", at("/bank/nema-zadatka")]);
});

test("a crawler is marked as a bot", async ({ browser }) => {
  const context = await browser.newContext({
    userAgent:
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  });
  const campaign = randomUUID();
  await (await context.newPage()).goto(at(`/theory?utm_campaign=${campaign}`));
  await expect
    .poll(() => visitOf(campaign))
    .toEqual(["page_view", "visit_started"]);
  const recorded = await rows((row) => row.utm_campaign === campaign);
  expect(recorded.every(({ bot }) => bot)).toBe(true);
  await context.close();
});

test("an automated browser is a bot on browser and server events", async ({
  page,
}) => {
  await page.goto(at("/bank/eks-001"));
  await answer(page, "3");
  await page.getByRole("button", { name: "Proveri" }).click();
  await expect(page.getByText("Nije tačno", { exact: true })).toBeVisible();
  await flush(page);
  const aid = await cookie(page.context(), "aid");
  await expect
    .poll(async () =>
      (await rows((row) => row.aid === aid)).map(({ source }) => source),
    )
    .toEqual(expect.arrayContaining(["browser", "server"]));
  const recorded = await rows((row) => row.aid === aid);
  expect(recorded.every(({ bot }) => bot)).toBe(true);
});

test("after opting out nothing is recorded", async ({ page, browser }) => {
  await page.goto("/privacy");
  await page.getByRole("button", { name: "Isključi analitiku" }).click();
  await expect(
    page.getByRole("button", { name: "Uključi analitiku" }),
  ).toBeVisible();
  await expect.poll(() => cookie(page.context(), "analytics")).toBe("off");
  expect(await cookie(page.context(), "aid")).toBeUndefined();
  await expect
    .poll(() => anonymousOnPrivacy("analytics_opted_out"))
    .toBeGreaterThan(0);

  const campaign = randomUUID();
  const control = await browser.newContext();
  await (await control.newPage()).goto(
    at(`/bank?utm_campaign=${campaign}-control`),
  );
  await page.goto(at(`/bank?utm_campaign=${campaign}`));
  await flush(page);
  await expect
    .poll(() => visitOf(`${campaign}-control`))
    .toEqual(["page_view", "visit_started"]);
  expect(await rows((row) => row.utm_campaign === campaign)).toEqual([]);
  expect(await cookie(page.context(), "aid")).toBeUndefined();
  await control.close();

  await page.goto("/privacy");
  await page.getByRole("button", { name: "Uključi analitiku" }).click();
  await expect(
    page.getByRole("button", { name: "Isključi analitiku" }),
  ).toBeVisible();
  await expect.poll(() => cookie(page.context(), "aid")).toBeDefined();
  await expect
    .poll(() => anonymousOnPrivacy("analytics_opted_in"))
    .toBeGreaterThan(0);
});
