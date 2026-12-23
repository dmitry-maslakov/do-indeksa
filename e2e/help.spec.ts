import type { Locator, Page } from "@playwright/test";
import { secondMs } from "@/lib/dates";
import {
  answer,
  at,
  expect,
  failFirstReveal,
  finish,
  hydrated,
  seedAttempt,
  test,
} from "./fixtures";

const chip = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name });

const hints = /^Nagoveštaj/;

const status = (page: Page) => page.locator("form > [role=status]");

const fields = (page: Page) => page.locator("math-field");

const box = (field: Locator) => field.locator("..");

async function typeInto(page: Page, index: number, value: string) {
  await page.waitForFunction(() => customElements.get("math-field"));
  const field = fields(page).nth(index);
  await field.click();
  await field.pressSequentially(value);
}

async function clear(page: Page, index: number) {
  await fields(page).nth(index).click();
  await page.keyboard.press("Backspace");
}

const delayChecks = (page: Page, id: string) =>
  page.route(new RegExp(`/bank/${id}`), async (route) => {
    if (!route.request().headers()["next-action"]) return route.continue();
    await new Promise((resolve) => setTimeout(resolve, secondMs));
    return route.continue();
  });

async function expectLocked(page: Page) {
  await expect(chip(page, "Proveri")).toBeHidden();
  await expect(page.getByRole("link", { name: "Preskoči" })).toBeHidden();
  await expect(
    page.getByRole("link", { name: "Sledeći zadatak" }),
  ).toBeVisible();
}

test("the help chips go from the weakest to the strongest", async ({
  page,
}) => {
  await page.goto(at("/bank/eks-001"));
  await expect(chip(page, "Nagoveštaj 1/2")).toBeVisible();
  await expect(chip(page, "Rezultat")).toBeVisible();
  await expect(chip(page, "Rešenje")).toBeVisible();
  const order = await page
    .locator("button")
    .filter({ hasText: /^(Nagoveštaj|Rezultat|Rešenje)/ })
    .allInnerTexts();
  expect(order.map((text) => text.split(/\s/)[0])).toEqual([
    "Nagoveštaj",
    "Rezultat",
    "Rešenje",
  ]);
});

test("the verdict goes into the status that was there before the check", async ({
  page,
}) => {
  await page.goto(at("/bank/eks-001"));
  const region = status(page).and(page.getByRole("status"));
  await expect(region).toBeEmpty();
  const before = await region.elementHandle();
  await answer(page, "3");
  await chip(page, "Proveri").click();
  await expect(region).toHaveText("Nije tačno");
  expect(await before?.textContent()).toBe("Nije tačno");
});

const nudge = (page: Page) =>
  page.getByText("Zapelo je? Prvi nagoveštaj često pomogne.");

test("three misses in a row point to the first hint until it is opened", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  for (const [i, id] of ["log-001", "kv-002", "trig-001"].entries())
    await seedAttempt(auth.db, profileId, id, false, 3 - i);
  await page.goto(at("/bank/eks-001"));
  await expect(nudge(page)).toBeVisible();
  await chip(page, "Nagoveštaj 1/2").click();
  await expect(nudge(page)).toBeHidden();
  await expect(chip(page, "Nagoveštaj 2/2")).toBeVisible();
});

test("a right answer ends the pointing to the first hint", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  for (const [i, id] of ["log-001", "kv-002", "trig-001"].entries())
    await seedAttempt(auth.db, profileId, id, false, 4 - i);
  await seedAttempt(auth.db, profileId, "log-002", true, 1);
  await page.goto(at("/bank/eks-001"));
  await expect(chip(page, "Nagoveštaj 1/2")).toBeVisible();
  await expect(nudge(page)).toBeHidden();
});

test("hints are numbered and the cards keep the order they were opened in", async ({
  page,
}) => {
  await page.goto(at("/bank/eks-001"));
  await chip(page, "Nagoveštaj 1/2").click();
  await expect(
    page.getByRole("heading", { name: "Nagoveštaj 1 od 2" }),
  ).toBeVisible();
  await expect(chip(page, "Nagoveštaj 2/2")).toBeVisible();
  await chip(page, "Nagoveštaj 2/2").click();
  await expect(
    page.getByRole("heading", { name: "Nagoveštaj 2 od 2" }),
  ).toBeVisible();
  await expect(chip(page, hints)).toBeHidden();
  await expect(chip(page, "Rezultat")).toBeVisible();
  await expect(fields(page).first()).toHaveJSProperty("readOnly", false);
  await chip(page, "Rešenje").click();
  await expect(
    page.locator("article").getByRole("heading", { level: 2 }),
  ).toHaveText(["Nagoveštaj 1 od 2", "Nagoveštaj 2 od 2", "Rešenje"]);
});

async function pressChip(page: Page, name: string) {
  await hydrated(page);
  await chip(page, name).focus();
  await page.keyboard.press("Enter");
}

test("an opened hint takes the focus and the next chip is one Tab away", async ({
  page,
}) => {
  await page.goto(at("/bank/eks-001"));
  await pressChip(page, "Nagoveštaj 1/2");
  const hint = page.getByRole("heading", { name: "Nagoveštaj 1 od 2" });
  await expect(hint).toBeFocused();
  await expect(hint).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Tab");
  await expect(chip(page, "Nagoveštaj 2/2")).toBeFocused();
});

for (const [id, name] of [
  ["eks-001", "Rešenje"],
  ["plan-001", "Rezultat"],
] as const)
  test(`${name} in ${id} moves the focus to its heading`, async ({ page }) => {
    await page.goto(at(`/bank/${id}`));
    await pressChip(page, name);
    const heading = page.getByRole("heading", { name, exact: true });
    await expect(heading).toBeFocused();
    await expect(heading).toBeInViewport({ ratio: 1 });
  });

test("Rezultat without a block moves the focus to Rešenje", async ({
  page,
}) => {
  await page.goto(at("/bank/eks-001"));
  await pressChip(page, "Rezultat");
  await expect(chip(page, "Rešenje")).toBeFocused();
});

test("a hint restored after a reload does not take the focus", async ({
  page,
}) => {
  await page.goto(at("/bank/eks-001"));
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      !!response.request().postData()?.includes('"part":0'),
  );
  await pressChip(page, "Nagoveštaj 1/2");
  await saved;
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Nagoveštaj 1 od 2" }),
  ).toBeVisible();
  await expect(page.locator("body")).toBeFocused();
});

test("Rezultat puts the answer into the field and locks it", async ({
  page,
}) => {
  await page.goto(at("/bank/eks-001"));
  await answer(page, "3");
  await chip(page, "Rezultat").click();
  const field = fields(page).first();
  await expect(field).toHaveJSProperty("value", "2");
  await expect(field).toHaveJSProperty("readOnly", true);
  await expect(box(field)).toHaveClass(/bg-data-tint/);
  await expect(status(page)).toHaveText("Prikazan rezultat");
  await expectLocked(page);
  await expect(page.getByRole("heading", { name: "Rezultat" })).toHaveCount(0);
  await expect(chip(page, hints)).toBeHidden();
  await expect(chip(page, "Rezultat")).toBeHidden();
  await expect(chip(page, "Rešenje")).toBeVisible();
});

test("Rešenje puts the answer into the field and opens the solution", async ({
  page,
}) => {
  await page.goto(at("/bank/eks-001"));
  await chip(page, "Nagoveštaj 1/2").click();
  await chip(page, "Rešenje").click();
  const field = fields(page).first();
  await expect(field).toHaveJSProperty("value", "2");
  await expect(field).toHaveJSProperty("readOnly", true);
  await expect(box(field)).toHaveClass(/bg-data-tint/);
  await expect(status(page)).toHaveText("Rešenje otvoreno");
  await expect(page.getByRole("heading", { name: "Rešenje" })).toBeVisible();
  await expectLocked(page);
  await expect(chip(page, hints)).toBeHidden();
  await expect(chip(page, "Rezultat")).toBeHidden();
  await expect(chip(page, "Rešenje")).toBeHidden();
});

test("Rezultat keeps the answer text when it says more than the fields", async ({
  page,
}) => {
  await page.goto(at("/bank/plan-001"));
  await hydrated(page);
  await chip(page, "Rezultat").click();
  await expect(fields(page).first()).toHaveJSProperty("readOnly", true);
  await expect(page.getByRole("heading", { name: "Rezultat" })).toBeVisible();
  await expect(
    page
      .getByText(/d_1|24/)
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
});

test("Rešenje after Rezultat opens the solution without a second answer block", async ({
  page,
}) => {
  await page.goto(at("/bank/eks-001"));
  await chip(page, "Rezultat").click();
  await chip(page, "Rešenje").click();
  await expect(page.getByRole("heading", { name: "Rešenje" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Rezultat" })).toHaveCount(0);
  await expect(status(page)).toHaveText("Rešenje otvoreno");
  await expect(fields(page).first()).toHaveJSProperty("value", "2");
});

test("after a correct answer only Rešenje stays and keeps the field green", async ({
  page,
}) => {
  await page.goto(at("/bank/eks-001"));
  await answer(page, "2");
  await chip(page, "Proveri").click();
  const field = fields(page).first();
  await expect(status(page)).toHaveText("Tačno");
  await expect(field).toHaveJSProperty("readOnly", true);
  await expectLocked(page);
  await expect(chip(page, hints)).toBeHidden();
  await expect(chip(page, "Rezultat")).toBeHidden();

  await chip(page, "Rešenje").click();
  await expect(page.getByRole("heading", { name: "Rešenje" })).toBeVisible();
  await expect(status(page)).toHaveText("Tačno");
  await expect(box(field)).toHaveClass(/bg-success-tint/);
  await expect(field).toHaveJSProperty("value", "2");
});

test("a correct answer after a hint is labelled uz nagoveštaj", async ({
  page,
}) => {
  await page.goto(at("/bank/eks-001"));
  await chip(page, "Nagoveštaj 1/2").click();
  await answer(page, "2");
  await chip(page, "Proveri").click();
  await expect(status(page)).toHaveText(/^Tačno\s*uz nagoveštaj$/);
  await expect(chip(page, hints)).toBeHidden();
});

test("a hint whose save failed is stored before the answer", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  const reveals = await failFirstReveal(page);
  await page.goto(at("/bank/eks-001"));
  await page.waitForLoadState("networkidle");
  await chip(page, "Nagoveštaj 1/2").click();
  await expect.poll(() => reveals.sent).toBe(1);
  await answer(page, "2");
  await chip(page, "Proveri").click();
  await expect(status(page)).toHaveText(/^Tačno\s*uz nagoveštaj$/);
  const { rows } = await auth.db.query(
    `select r.part, r.created_at < a.created_at as before
     from reveals r join attempts a on a.session_id = r.session_id
     where r.profile_id = $1`,
    [profileId],
  );
  expect(rows).toEqual([{ part: "hint1", before: true }]);
  await page.reload();
  await expect(status(page)).toHaveText(/^Tačno\s*uz nagoveštaj$/);
});

test("a solution in a review is stored at the press after a failed save", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  const stored = async () => {
    const { rows } = await auth.db.query(
      "select part from reveals where profile_id = $1",
      [profileId],
    );
    return rows;
  };
  await page.goto(at("/variants/set-eks-001"));
  await answer(page, "3");
  await finish(page);
  await expect(page).toHaveURL(/\/review\/[0-9a-f]{8}$/);
  const reveals = await failFirstReveal(page);
  const solution = chip(page, "Rešenje");
  const failed = page.waitForResponse((response) => response.status() === 500);
  await solution.click();
  await failed;
  await page.waitForTimeout(secondMs / 2);
  await expect(solution).toHaveAttribute("aria-expanded", "true");
  expect(await stored()).toEqual([]);
  await solution.click();
  await expect.poll(stored).toEqual([{ part: "solution" }]);
  await solution.click();
  await expect(solution).toHaveAttribute("aria-expanded", "true");
  expect(reveals.sent).toBe(2);
});

test("a part solved alone locks at once while the others stay open", async ({
  page,
}) => {
  await page.goto(at("/bank/kv-002"));
  await typeInto(page, 0, "5");
  await typeInto(page, 1, "1");
  await chip(page, "Proveri").click();
  await expect(status(page)).toHaveText("Nije tačno");
  await expect(fields(page).nth(0)).toHaveJSProperty("readOnly", true);
  await expect(box(fields(page).nth(0))).toHaveClass(/bg-success-tint/);
  await expect(fields(page).nth(1)).toHaveJSProperty("readOnly", false);
  await expect(box(fields(page).nth(1))).toHaveClass(/bg-error-tint/);
  await expect(chip(page, "Proveri")).toBeVisible();
  await expect(chip(page, hints)).toBeVisible();

  await clear(page, 1);
  await typeInto(page, 1, "4");
  await typeInto(page, 2, "6");
  await expect(box(fields(page).nth(0))).toHaveClass(/bg-success-tint/);
  await chip(page, "Proveri").click();
  await expect(status(page)).toHaveText("Tačno");
  for (const index of [0, 1, 2])
    await expect(fields(page).nth(index)).toHaveJSProperty("readOnly", true);
  await expectLocked(page);
});

test("a corrected answer shows no verdict while it is being checked", async ({
  page,
}) => {
  await page.goto(at("/bank/kv-002"));
  await typeInto(page, 0, "5");
  await typeInto(page, 1, "1");
  await chip(page, "Proveri").click();
  await expect(status(page)).toHaveText("Nije tačno");

  await delayChecks(page, "kv-002");
  await clear(page, 1);
  await typeInto(page, 1, "4");
  await typeInto(page, 2, "6");
  await chip(page, "Proveri").click();
  await page.waitForTimeout(secondMs / 2);
  await expect(status(page)).toBeEmpty();
  await expect(box(fields(page).nth(1))).not.toHaveClass(/bg-error-tint/);
  await expect(status(page)).toHaveText("Tačno");
});

test("Enter in a formula field shows the verdict of a wrong answer", async ({
  page,
}) => {
  await page.goto(at("/bank/eks-001"));
  await answer(page, "3");
  await page.keyboard.press("Enter");
  await expect(status(page)).toHaveText("Nije tačno");
  await expect(box(fields(page).first())).toHaveClass(/bg-error-tint/);
  await expect(chip(page, "Proveri")).toBeDisabled();
});

test("an answer changed during a check gets no verdict and can be checked", async ({
  page,
}) => {
  await page.goto(at("/bank/eks-001"));
  await answer(page, "3");
  await delayChecks(page, "eks-001");
  await chip(page, "Proveri").click();
  await expect(chip(page, "Proveri")).toBeDisabled();
  await typeInto(page, 0, "4");
  await expect(chip(page, "Proveri")).toBeDisabled();
  await expect(chip(page, "Proveri")).toBeEnabled();
  await expect(status(page)).toBeEmpty();
  await expect(box(fields(page).first())).not.toHaveClass(/bg-error-tint/);

  await clear(page, 0);
  await clear(page, 0);
  await typeInto(page, 0, "2");
  await chip(page, "Proveri").click();
  await expect(status(page)).toHaveText("Tačno");
});

test("the check button is disabled from the click and sends one check", async ({
  page,
}) => {
  const checks: string[] = [];
  const session = Promise.withResolvers<void>();
  await page.route(/\/bank\/eks-001/, async (route) => {
    const body = route.request().postData() ?? "";
    if (body.includes("clientId")) checks.push(body);
    if (body.includes("tz")) await session.promise;
    return route.continue();
  });
  await page.goto(at("/bank/eks-001"));
  await answer(page, "2");
  await chip(page, "Proveri").dblclick();
  await expect(chip(page, "Proveri")).toBeDisabled();
  await fields(page).first().press("Enter");
  expect(checks).toHaveLength(0);
  session.resolve();
  await expect(status(page)).toHaveText("Tačno");
  expect(checks).toHaveLength(1);
});

test("Rezultat in a task with parts keeps the parts solved alone", async ({
  page,
}) => {
  await page.goto(at("/bank/kv-002"));
  await typeInto(page, 0, "5");
  await typeInto(page, 1, "1");
  await chip(page, "Proveri").click();
  await expect(status(page)).toHaveText("Nije tačno");
  await chip(page, "Rezultat").click();
  await expect(status(page)).toHaveText("Prikazan rezultat1 od 3 tvoje");
  const expected = ["5", "4", "6"];
  for (const [index, value] of expected.entries()) {
    await expect(fields(page).nth(index)).toHaveJSProperty("value", value);
    await expect(fields(page).nth(index)).toHaveJSProperty("readOnly", true);
  }
  await expect(box(fields(page).nth(0))).toHaveClass(/bg-success-tint/);
  await expect(box(fields(page).nth(1))).toHaveClass(/bg-data-tint/);
  await expect(box(fields(page).nth(2))).toHaveClass(/bg-data-tint/);
  await expectLocked(page);
  await expect(chip(page, hints)).toBeHidden();
  await expect(chip(page, "Rešenje")).toBeVisible();
});

test("the help ladder fits a phone", { tag: "@mobile" }, async ({ page }) => {
  await page.goto(at("/bank/eks-001"));
  await chip(page, "Rezultat").click();
  await expect(fields(page).first()).toHaveJSProperty("value", "2");
  await expect(status(page)).toHaveText("Prikazan rezultat");
  await expect(page.getByRole("link", { name: "Sledeći" })).toBeVisible();
  await expect(chip(page, "Rešenje")).toBeVisible();
  const width = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  expect(width).toBeLessThanOrEqual(0);
});

test.describe("before scripts run", () => {
  test.use({ javaScriptEnabled: false });

  test("the hints and the solution are in the page but closed", async ({
    page,
  }) => {
    await page.goto(at("/bank/eks-001"));
    const headings = page
      .locator("article")
      .getByRole("heading", { level: 2, includeHidden: true });
    await expect(headings).toHaveText([
      "Nagoveštaj 1 od 2",
      "Nagoveštaj 2 od 2",
      "Rešenje",
    ]);
    for (const heading of await headings.all())
      await expect(heading).toBeHidden();
  });
});
