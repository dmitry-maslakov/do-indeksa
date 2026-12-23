import type { Locator, Page } from "@playwright/test";
import { secondMs } from "@/lib/dates";
import {
  answer,
  at,
  expect,
  holdActions,
  hydrated,
  seedAttempt,
  seedReveal,
  seedSkip,
  taskSaved,
  test,
} from "./fixtures";

const bankOnly = () =>
  test.skip(
    process.env.CONTENT_DIR !== "bank",
    "needs a topic with many tasks",
  );

const rail = (page: Page) => {
  const aside = page.getByRole("complementary", { name: "Preporučeno" });
  return {
    aside,
    rows: aside.locator("a[data-id]"),
    current: aside.locator("a[data-id][aria-current=page]"),
    list: aside.locator("div.overflow-y-auto"),
  };
};

const tall = (page: Page) => page.setViewportSize({ width: 1280, height: 900 });

const about = (body: string) => body.includes('"taskId":"eks-001"');
const opens = (body: string) => about(body) && body.includes('"tz"');
const skips = (body: string) => about(body) && !opens(body);

const scrollTop = (list: Locator) => list.evaluate((el) => el.scrollTop);

async function topOf(row: Locator, list: Locator) {
  const [at, within] = await Promise.all([
    row.boundingBox(),
    list.boundingBox(),
  ]);
  return (at?.y ?? 0) - (within?.y ?? 0);
}

async function driftOf(row: Locator, list: Locator, placed: number) {
  const moved = (await topOf(row, list)) - placed;
  const bottom = await list.evaluate(
    (el) => el.scrollTop >= el.scrollHeight - el.clientHeight - 1,
  );
  return moved > 0 && bottom ? 0 : Math.abs(moved);
}

async function settled(page: Page, list: Locator) {
  let last = "";
  await expect
    .poll(
      async () => {
        const now = `${page.url()} ${await scrollTop(list)}`;
        const same = now === last;
        last = now;
        return same;
      },
      { intervals: [250] },
    )
    .toBe(true);
}

const slowActions = (page: Page) =>
  page.route(/\/bank\//, async (route) => {
    if (route.request().headers()["next-action"])
      await new Promise((resolve) => setTimeout(resolve, secondMs));
    return route.continue();
  });

async function skip(page: Page) {
  const from = page.url();
  const { rows, current } = rail(page);
  const id = await current.getAttribute("data-id");
  await page.getByRole("link", { name: "Preskoči" }).click();
  await expect(page).not.toHaveURL(from);
  await expect(rows.and(page.locator(`[data-id="${id}"]`))).toContainText(
    "preskočen",
  );
}

test("the rail names itself and marks the task the student is on", async ({
  page,
  errors,
}) => {
  await page.goto(at("/bank/eks-001"));
  const { aside, rows, current } = rail(page);

  await expect(aside).toBeVisible();
  await expect(current).toHaveAttribute("data-id", "eks-001");
  await expect(rows.filter({ hasText: "Eksponencijalne" })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a skipped task is named in words", async ({ page }) => {
  const opened = taskSaved(page, "eks-001");
  await page.goto(at("/bank/eks-001"));
  const { rows } = rail(page);
  await expect(rows.first()).toBeVisible();
  await opened;

  await slowActions(page);
  await skip(page);
  await expect(rows.and(page.locator('[data-id="eks-001"]'))).toContainText(
    "preskočen",
  );
});

test("a task skipped before its opening is saved is skipped on the next page", async ({
  page,
}) => {
  const saveOpening = await holdActions(page, opens);
  const saveSkip = await holdActions(page, skips);
  await holdActions(page, (body) => !about(body));
  await page.goto(at("/bank/eks-001"));
  const { rows } = rail(page);
  await hydrated(page);
  const from = page.url();
  const skipped = page.waitForRequest((r) => skips(r.postData() ?? ""));

  await page.getByRole("link", { name: "Preskoči" }).click();
  saveOpening();
  await skipped;
  expect(page.url()).toBe(from);
  saveSkip();
  await expect(page).not.toHaveURL(from);
  await expect(rows.and(page.locator('[data-id="eks-001"]'))).toContainText(
    "preskočen",
  );
});

test("a right answer is named in words", async ({ page }) => {
  await page.goto(at("/bank/eks-001"));
  const { current, rows } = rail(page);
  await answer(page, "2");
  await page.getByRole("button", { name: "Proveri" }).click();
  await expect(current).toContainText("tačno");

  await page.getByRole("link", { name: "Sledeći zadatak" }).click();
  await expect(rows.and(page.locator('[data-id="eks-001"]'))).toContainText(
    "tačno",
  );
});

test("a wrong answer is named in words", async ({ page }) => {
  await page.goto(at("/bank/eks-001"));
  const { current, rows } = rail(page);
  await answer(page, "5");
  await page.getByRole("button", { name: "Proveri" }).click();
  await expect(current).toContainText("netačno");

  await page.getByRole("link", { name: "Dalje" }).click();
  await expect(rows.and(page.locator('[data-id="eks-001"]'))).toContainText(
    "netačno",
  );
});

test("a repeat stays a repeat once it is opened", async ({ page, auth }) => {
  const { profileId } = await auth.signIn();
  await seedAttempt(auth.db, profileId, "eks-001", false, 48);
  await page.goto(at("/bank/eks-002"));
  const { rows, current } = rail(page);
  const repeat = rows.and(page.locator('[data-id="eks-001"]'));
  await expect(repeat).toContainText("ponavljanje");

  await repeat.click();
  await expect(current).toHaveAttribute("data-id", "eks-001");
  await expect(current).toContainText("ponavljanje");
  await expect(current).not.toContainText("netačno");
  await expect(page.getByText("ponavljanje", { exact: true })).toHaveCount(2);
  await expect(page.getByText("ranije netačno")).toHaveCount(0);

  await page.reload();
  await expect(current).toContainText("ponavljanje");
  await expect(current).not.toContainText("netačno");
});

test("a task whose result was shown says so", async ({ page }) => {
  const opened = taskSaved(page, "eks-001");
  await page.goto(at("/bank/eks-001"));
  const { rows } = rail(page);
  await opened;

  const revealed = taskSaved(page, "eks-001");
  await page.getByRole("button", { name: "Rezultat" }).click();
  await revealed;
  await page.getByRole("link", { name: "Sledeći zadatak" }).click();
  await expect(rows.and(page.locator('[data-id="eks-001"]'))).toContainText(
    "pogledan odgovor",
  );
});

test("Preskoči leads to the row after the current one", async ({ page }) => {
  await page.goto(at("/bank/eks-001"));
  const { rows, current } = rail(page);
  await expect(rows.nth(0)).toHaveAttribute("data-id", "eks-001");
  const id = (await rows.nth(1).getAttribute("data-id")) ?? "";

  await skip(page);
  await expect(current).toHaveAttribute("data-id", id);
  await expect(current).toHaveCount(1);
});

test("the next task link waits for the list", async ({ page, errors }) => {
  await page.goto(at("/bank/topic/exponential-equations"), {
    waitUntil: "networkidle",
  });
  const { promise, resolve: load } = Promise.withResolvers<void>();
  await page.route(/\/bank\//, async (route, request) => {
    if (!request.headers()["next-router-segment-prefetch"]) await promise;
    return route.fallback();
  });
  const tab = page
    .getByRole("navigation", { name: "Banka zadataka" })
    .getByRole("link", { name: "Preporučeno" });
  const opened = (await tab.getAttribute("href")) ?? "";
  await tab.click();
  await page.getByRole("button", { name: "Rezultat" }).click();
  await expect(
    page.getByRole("button", { name: "Sledeći zadatak" }),
  ).toBeDisabled();

  load();
  const next = page.getByRole("link", { name: "Sledeći zadatak" });
  await expect(next).toHaveAttribute("href", /\/bank\/[\w-]+$/);
  await next.click();
  await expect(page).not.toHaveURL(opened);
  await expect(rail(page).current).toBeVisible();
  expect(errors).toEqual([]);
});

test("a topic chosen while the next task is loading opens", async ({
  page,
}) => {
  await page.goto(at("/bank/eks-001"));
  await expect(rail(page).current).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("link", { name: "Preskoči" }).click();
  await page.waitForURL(({ pathname }) => pathname !== at("/bank/eks-001"));
  const topic = page.getByLabel("Tema");
  await topic.selectOption({ label: "Logaritmi" });

  await expect(topic).toHaveValue("logarithms");
  await expect(page).not.toHaveURL(/\/bank\/eks-[\w-]+$/);
});

test("a topic chosen while a skip is being saved opens", async ({ page }) => {
  const save = await holdActions(page);
  await page.goto(at("/bank/eks-001"));
  await expect(rail(page).current).toBeVisible();
  await hydrated(page);
  await page.getByRole("link", { name: "Preskoči" }).click();
  const topic = page.getByLabel("Tema");
  await topic.selectOption({ label: "Logaritmi" });
  save();

  await expect(topic).toHaveValue("logarithms");
  await expect(page).not.toHaveURL(/\/bank\/eks-[\w-]+$/);
});

const laterChoices = [
  {
    name: "a row of the list",
    link: (page: Page) =>
      rail(page).aside.locator("a[data-id]:not([aria-current])").nth(1),
  },
  {
    name: "Svi zadaci",
    link: (page: Page) =>
      rail(page).aside.getByRole("link", { name: "Svi zadaci" }),
  },
  {
    name: "the back link of the phone bar",
    width: 390,
    link: (page: Page) =>
      page.getByRole("main").getByRole("link", { name: "Nazad" }),
  },
];

for (const { name, width = 1280, link } of laterChoices)
  test(`${name} pressed while a skip is being saved opens`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const save = await holdActions(page);
    await page.goto(at("/bank/eks-001"));
    const skip = page.getByRole("link", { name: "Preskoči" });
    await expect(skip).toBeVisible();
    await hydrated(page);
    const chosen = (await link(page).getAttribute("href")) ?? "";
    expect(chosen).not.toBe(await skip.getAttribute("href"));
    const saved = page.waitForResponse((response) =>
      skips(response.request().postData() ?? ""),
    );
    await skip.click();
    await link(page).click();
    save();

    await saved;
    await expect(page).toHaveURL(chosen);
    await page.waitForTimeout(secondMs / 2);
    await expect(page).toHaveURL(chosen);
  });

test("a task opened and left without new data is not offered again", async ({
  page,
}) => {
  await page.goto(at("/bank/eks-001"));
  await expect(rail(page).current).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.route(/\/bank\/eks-/, (route, request) => {
    if (skips(request.postData() ?? "")) return route.fulfill({ status: 500 });
    const headers = request.headers();
    if (!headers.rsc || headers["next-router-segment-prefetch"])
      return route.fallback();
  });
  const skip = page.getByRole("link", { name: "Preskoči" });
  const next = (await skip.getAttribute("href")) ?? "";
  await skip.click();
  await expect(page).toHaveURL(next);
  await expect(skip).not.toHaveAttribute("href", next);
  const upcoming = (await skip.getAttribute("href")) ?? "";

  await page.goBack();
  await expect(page).toHaveURL(at("/bank/eks-001"));
  await expect(skip).toHaveAttribute("href", upcoming);
});

test("the rail shows five upcoming tasks", async ({ page }) => {
  bankOnly();
  await page.goto(at("/bank/start/exponential-equations"));
  const { rows, current } = rail(page);
  await expect(current).toBeVisible();

  await expect(rows).toHaveCount(6);
});

test("the list follows the student and offers a way back once scrolled away", async ({
  page,
}) => {
  bankOnly();
  test.slow();
  await tall(page);
  await page.goto(at("/bank/start/exponential-equations"));
  const { current, list, rows } = rail(page);
  await expect(current).toBeVisible();

  const height = await list.evaluate((el) => el.clientHeight);
  const depth = async () =>
    (await topOf(current, list)) + (await scrollTop(list));
  for (let skips = 1; (await depth()) < height; skips++) {
    await skip(page);
    await settled(page, list);
    await expect(rows).toHaveCount(skips + 6);
  }
  await expect(current).toBeInViewport();
  await expect.poll(() => scrollTop(list)).toBeGreaterThan(0);
  await settled(page, list);
  const placed = await topOf(current, list);
  await skip(page);
  await expect.poll(() => driftOf(current, list, placed)).toBeLessThan(8);

  const box = await list.boundingBox();
  await page.mouse.move((box?.x ?? 0) + 100, (box?.y ?? 0) + 200);
  await page.mouse.wheel(0, -3000);
  await expect.poll(() => scrollTop(list)).toBe(0);
  const pill = page.getByRole("button", { name: "Sada rešavaš" });
  await expect(pill).toBeVisible();
  await expect(current).not.toBeInViewport({ ratio: 0.5 });

  await pill.click();
  await expect(current).toBeInViewport();
  await expect(current).toBeFocused();
  await expect(pill).toBeHidden();

  await page.mouse.move((box?.x ?? 0) + 100, (box?.y ?? 0) + 200);
  await page.mouse.wheel(0, -3000);
  await settled(page, list);
  await skip(page);
  await expect(current).toBeInViewport({ ratio: 1 });
  await expect(pill).toBeHidden();
});

test("steps taken in quick succession leave the current row where it was", async ({
  page,
}) => {
  bankOnly();
  test.slow();
  await tall(page);
  await page.goto(at("/bank/start/exponential-equations"));
  const { current, list, rows } = rail(page);
  await expect(current).toBeVisible();
  for (let i = 0; i < 8; i++) await skip(page);
  await expect.poll(() => rows.count()).toBe(14);
  await settled(page, list);
  const placed = await topOf(current, list);

  for (let i = 0; i < 3; i++) {
    await page.getByRole("link", { name: "Preskoči" }).click();
    await page.waitForTimeout(120);
  }
  await skip(page);
  await settled(page, list);
  await expect.poll(() => driftOf(current, list, placed)).toBeLessThan(20);
});

test("a step after going back to an earlier task still follows the current row", async ({
  page,
}) => {
  bankOnly();
  await tall(page);
  await page.goto(at("/bank/start/exponential-equations"));
  const { current, list, rows } = rail(page);
  await expect(current).toBeVisible();
  for (let i = 0; i < 8; i++) await skip(page);
  await expect.poll(() => rows.count()).toBe(14);
  await settled(page, list);

  const earlier = rows.nth(6);
  const id = (await earlier.getAttribute("data-id")) ?? "";
  await earlier.click();
  await expect(current).toHaveAttribute("data-id", id);
  await settled(page, list);

  await skip(page);
  await settled(page, list);
  await expect(current).toBeInViewport();
  await expect(page.getByRole("button", { name: "Sada rešavaš" })).toBeHidden();
});

test("a click on a row brings it to where the open task was", async ({
  page,
}) => {
  bankOnly();
  await tall(page);
  await page.goto(at("/bank/start/exponential-equations"));
  const { current, list, rows } = rail(page);
  await expect(current).toBeVisible();
  for (let i = 0; i < 8; i++) await skip(page);
  await expect.poll(() => rows.count()).toBe(14);
  await settled(page, list);
  const placed = await topOf(current, list);

  const row = rows.nth(7);
  const id = await row.getAttribute("data-id");
  await row.click();
  await expect(page).toHaveURL(new RegExp(`/bank/${id}$`));
  await expect(current).toHaveAttribute("data-id", id ?? "");
  await settled(page, list);
  expect(await driftOf(current, list, placed)).toBeLessThan(8);
});

test("a click on an upcoming row keeps the rows around it steady", async ({
  page,
}) => {
  bankOnly();
  await tall(page);
  await page.goto(at("/bank/start/exponential-equations"));
  const { current, list, rows } = rail(page);
  await expect(current).toBeVisible();
  for (let i = 0; i < 8; i++) await skip(page);
  await expect.poll(() => rows.count()).toBe(14);
  await settled(page, list);

  await list.evaluate((el) => {
    const log = { height: el.scrollHeight, shortest: el.scrollHeight };
    Object.assign(window, { railLog: log });
    const sample = () => {
      log.shortest = Math.min(log.shortest, el.scrollHeight);
      requestAnimationFrame(sample);
    };
    sample();
  });
  const row = rows.nth(10);
  const id = (await row.getAttribute("data-id")) ?? "";
  await row.click();
  await expect(current).toHaveAttribute("data-id", id);
  await settled(page, list);

  const log = await page.evaluate(
    () =>
      (
        window as unknown as {
          railLog: { height: number; shortest: number };
        }
      ).railLog,
  );
  expect(log.shortest).toBeGreaterThanOrEqual(log.height - 3);
});

test("the nearest earlier session shows above the visit and the rest load on scroll", async ({
  page,
  auth,
  errors,
}) => {
  const { profileId } = await auth.signIn();
  await seedAttempt(auth.db, profileId, "eks-001", false, 240);
  await seedAttempt(auth.db, profileId, "eks-002", true, 146);
  await seedAttempt(auth.db, profileId, "eks-001", true, 121);
  await seedReveal(auth.db, profileId, "eks-002", "answer", 96);
  await seedSkip(auth.db, profileId, "eks-003", 96);
  await seedAttempt(auth.db, profileId, "eks-001", false, 72);
  await seedAttempt(auth.db, profileId, "eks-002", true, 26);
  await seedSkip(auth.db, profileId, "eks-002");
  const opened: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/api/bank/sessions" && url.searchParams.has("group"))
      opened.push(url.href);
  });
  await page.goto(at("/bank/eks-003"));
  const { aside, rows, current, list } = rail(page);
  const headings = list.getByRole("heading");
  const earlier = aside.locator("a[data-earlier]");
  await expect(current).toHaveAttribute("data-id", "eks-003");
  await expect(headings).toHaveCount(4);
  await expect(earlier).toHaveCount(0);
  await settled(page, list);
  await expect(headings.last()).toBeInViewport();
  await expect(headings.last()).toContainText("· 1");
  await expect(headings.nth(2)).not.toBeInViewport();
  await expect(rows.first()).toBeInViewport();

  await list.evaluate((el) => {
    el.scrollTop = 0;
  });
  await expect(headings).toHaveCount(6);
  await expect(headings.last()).toBeInViewport();
  for (const heading of await headings.all())
    await expect(heading.getByRole("button")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  await expect(headings.first()).toContainText("· 1");

  const newest = headings.last().getByRole("button");
  await settled(page, list);
  const placed = await topOf(newest, list);
  expect(opened).toEqual([]);
  await newest.click();
  await expect(newest).toHaveAttribute("aria-expanded", "true");
  await expect(earlier).toHaveCount(1);
  await expect(earlier.first()).toHaveAttribute("data-earlier", "eks-002");
  await expect(earlier.first()).toContainText("tačno");
  await expect
    .poll(async () => Math.abs((await topOf(newest, list)) - placed))
    .toBeLessThan(2);
  expect(opened).toHaveLength(1);

  const revealed = headings.nth(3).getByRole("button");
  await revealed.click();
  await expect(earlier).toHaveCount(2);
  await expect(earlier.first()).toContainText("pogledan odgovor");
  await expect(aside.locator('a[data-earlier="eks-003"]')).toHaveCount(0);
  await expect(rows.and(page.locator('[data-id="eks-002"]'))).toContainText(
    "preskočen",
  );

  await rows.and(page.locator('[data-id="eks-002"]')).click();
  await expect(current).toHaveAttribute("data-id", "eks-002");
  await expect(headings).toHaveCount(4);
  await expect(earlier).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a session that loads after another task is opened stays closed", async ({
  page,
  auth,
  errors,
}) => {
  const { profileId } = await auth.signIn();
  await seedAttempt(auth.db, profileId, "eks-001", true, 72);
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route(/\/api\/bank\/sessions\?.*group=/, async (route) => {
    await promise;
    return route.continue();
  });
  await page.goto(at("/bank/eks-003"));
  const { aside, rows, current, list } = rail(page);
  const heading = list.getByRole("heading").getByRole("button");
  const loaded = page.waitForResponse(/group=/);
  await heading.click();
  const next = rows.nth(1);
  const id = (await next.getAttribute("data-id")) ?? "";
  await next.click();
  await expect(current).toHaveAttribute("data-id", id);
  resolve();
  await loaded;

  await settled(page, list);
  await expect(heading).toHaveAttribute("aria-expanded", "false");
  await expect(aside.locator("a[data-earlier]")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a session whose key changed on the server opens after the headings load again", async ({
  page,
  auth,
  errors,
}) => {
  const { profileId } = await auth.signIn();
  await seedAttempt(auth.db, profileId, "eks-001", true, 72);
  await page.route(
    (url) =>
      url.pathname === "/api/bank/sessions" && !url.searchParams.has("group"),
    async (route) => {
      const response = await route.fetch();
      const { tz, groups } = await response.json();
      const [group] = groups;
      const old = { ...group, key: "old", count: 9 };
      return route.fulfill({ response, json: { tz, groups: [old] } });
    },
    { times: 1 },
  );
  await page.goto(at("/bank/eks-003"));
  const { aside, list } = rail(page);
  const heading = list.getByRole("heading").getByRole("button");
  await expect(heading).toContainText("· 9");
  await heading.click();
  await expect(heading).toContainText("· 1");
  await expect(heading).toHaveAttribute("aria-expanded", "false");

  await heading.click();
  await expect(heading).toHaveAttribute("aria-expanded", "true");
  await expect(aside.locator("a[data-earlier]")).toHaveAttribute(
    "data-earlier",
    "eks-001",
  );
  expect(errors).toEqual([]);
});

test("a task opened again keeps its earlier result until it is answered", async ({
  page,
  auth,
  errors,
}) => {
  const { profileId } = await auth.signIn();
  await seedAttempt(auth.db, profileId, "eks-002", true, 240);
  await page.goto(at("/bank/eks-002"));
  const { current } = rail(page);
  const earlier = page.getByText("rešen ranije", { exact: true });
  await expect(current).toHaveAttribute("data-id", "eks-002");
  await expect(earlier).toHaveCount(2);
  await expect(current).toContainText("rešen ranije");

  await page.reload();
  await expect(current).toHaveAttribute("data-id", "eks-002");
  await expect(earlier).toHaveCount(2);

  await answer(page, "0");
  await page.getByRole("button", { name: "Proveri" }).click();
  await expect(page.getByText("Nije tačno", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("article").getByText("rešen ranije", { exact: true }),
  ).toHaveCount(0, { timeout: 0 });
  await page.reload();
  await expect(current).toContainText("netačno");
  await expect(earlier).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the phone bar says where the student is in the visit", {
  tag: "@mobile",
}, async ({ page }) => {
  const opened = taskSaved(page, "eks-001");
  await page.goto(at("/bank/eks-001"));
  const bar = page.getByRole("button", { name: /Eksponencijalne/ });
  await expect(bar).toContainText("1. zadatak");
  await opened;

  await page.getByRole("link", { name: "Preskoči" }).click();
  await expect(bar).toContainText("2. zadatak");
  const sheet = page.getByRole("dialog", { name: "Zadaci teme" });
  await expect(async () => {
    if (!(await sheet.isVisible())) await bar.click();
    await expect(sheet).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(sheet.locator("a[data-id][aria-current=page]")).toBeVisible();
});
