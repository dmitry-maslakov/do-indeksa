import type { Locator, Page } from "@playwright/test";
import type { Client } from "pg";
import { hourMs, secondMs } from "@/lib/dates";
import {
  answer,
  at,
  expect,
  failFirstReveal,
  holdActions,
  seedAttempt,
  seedReveal,
  test,
} from "./fixtures";

const chip = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name });

const hints = /^Nagoveštaj/;

const status = (page: Page) => page.locator("form > [role=status]");

const fields = (page: Page) => page.locator("math-field");

const box = (field: Locator) => field.locator("..");

const recorded = async (
  db: Client,
  table: "attempts" | "reveals",
  profileId: string,
  taskId: string,
) =>
  (
    await db.query(
      `select count(*)::int as n from ${table} where profile_id = $1 and task_id = $2`,
      [profileId, taskId],
    )
  ).rows[0].n;

async function typeInto(page: Page, index: number, value: string) {
  await page.waitForFunction(() => customElements.get("math-field"));
  const field = fields(page).nth(index);
  await field.click();
  await field.pressSequentially(value);
}

async function expectLocked(page: Page) {
  await expect(chip(page, "Proveri")).toBeHidden();
  await expect(page.getByRole("link", { name: "Preskoči" })).toBeHidden();
  await expect(
    page.getByRole("link", { name: "Sledeći zadatak" }),
  ).toBeVisible();
}

test("Rezultat keeps the field locked and filled after a reload", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await page.goto(at("/bank/eks-001"));
  await answer(page, "3");
  await chip(page, "Rezultat").click();
  await expect(status(page)).toHaveText("Prikazan rezultat");
  await expect
    .poll(() => recorded(auth.db, "reveals", profileId, "eks-001"))
    .toBe(1);

  await page.reload();
  const field = fields(page).first();
  await expect(field).toHaveJSProperty("value", "2");
  await expect(field).toHaveJSProperty("readOnly", true);
  await expect(box(field)).toHaveClass(/bg-data-tint/);
  await expect(status(page)).toHaveText("Prikazan rezultat");
  await expectLocked(page);
  await expect(chip(page, hints)).toBeHidden();
  await expect(chip(page, "Rezultat")).toBeHidden();
  await expect(chip(page, "Rešenje")).toBeVisible();
});

test("the solution keeps its card, the hints and the lock after a reload", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await page.goto(at("/bank/eks-001"));
  await chip(page, "Nagoveštaj 1/2").click();
  await chip(page, "Rešenje").click();
  await expect(status(page)).toHaveText("Rešenje otvoreno");
  await expect
    .poll(() => recorded(auth.db, "reveals", profileId, "eks-001"))
    .toBe(2);

  await page.reload();
  const field = fields(page).first();
  await expect(field).toHaveJSProperty("value", "2");
  await expect(field).toHaveJSProperty("readOnly", true);
  await expect(box(field)).toHaveClass(/bg-data-tint/);
  await expect(status(page)).toHaveText("Rešenje otvoreno");
  await expect(
    page.locator("article").getByRole("heading", { level: 2 }),
  ).toHaveText(["Nagoveštaj 1 od 2", "Rešenje"]);
  await expectLocked(page);
  await expect(chip(page, hints)).toBeHidden();
  await expect(chip(page, "Rešenje")).toBeHidden();
});

test("a hint opened alone is still open after a reload", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await page.goto(at("/bank/eks-001"));
  await chip(page, "Nagoveštaj 1/2").click();
  await expect
    .poll(() => recorded(auth.db, "reveals", profileId, "eks-001"))
    .toBe(1);

  await page.reload();
  await expect(
    page.locator("article").getByRole("heading", { level: 2 }),
  ).toHaveText("Nagoveštaj 1 od 2");
  await expect(chip(page, "Nagoveštaj 2/2")).toBeVisible();
  await expect(chip(page, "Proveri")).toBeVisible();
});

test("a right answer stays green and locked after a reload", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await page.goto(at("/bank/eks-001"));
  await chip(page, "Nagoveštaj 1/2").click();
  await answer(page, "2");
  await chip(page, "Proveri").click();
  await expect(status(page)).toHaveText(/^Tačno\s*uz nagoveštaj$/);
  await expect
    .poll(() => recorded(auth.db, "attempts", profileId, "eks-001"))
    .toBe(1);

  await page.reload();
  const field = fields(page).first();
  await expect(field).toHaveJSProperty("value", "2");
  await expect(field).toHaveJSProperty("readOnly", true);
  await expect(box(field)).toHaveClass(/bg-success-tint/);
  await expect(status(page)).toHaveText(/^Tačno\s*uz nagoveštaj$/);
  await expectLocked(page);
  await expect(chip(page, hints)).toBeHidden();
  await expect(chip(page, "Rezultat")).toBeHidden();
  await expect(chip(page, "Rešenje")).toBeVisible();
});

test("a part solved alone stays locked after a reload and is sent with the others", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await page.goto(at("/bank/kv-002"));
  await typeInto(page, 0, "5");
  await typeInto(page, 1, "1");
  await chip(page, "Proveri").click();
  await expect(status(page)).toHaveText("Nije tačno");
  await expect
    .poll(() => recorded(auth.db, "attempts", profileId, "kv-002"))
    .toBe(1);

  await page.reload();
  await expect(fields(page).nth(0)).toHaveJSProperty("value", "5");
  await expect(fields(page).nth(0)).toHaveJSProperty("readOnly", true);
  await expect(box(fields(page).nth(0))).toHaveClass(/bg-success-tint/);
  await expect(fields(page).nth(1)).toHaveJSProperty("readOnly", false);
  await expect(fields(page).nth(2)).toHaveJSProperty("readOnly", false);
  await expect(chip(page, "Proveri")).toBeVisible();

  await typeInto(page, 1, "4");
  await typeInto(page, 2, "6");
  await chip(page, "Proveri").click();
  await expect(status(page)).toHaveText("Tačno");
  await expectLocked(page);
});

test("an answer sent after Rezultat was opened elsewhere is not recorded", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await page.goto(at("/bank/eks-001"));
  await page.waitForFunction(() => customElements.get("math-field"));
  const other = await page.context().newPage();
  await other.goto(at("/bank/eks-001"));
  await chip(other, "Rezultat").click();
  await expect
    .poll(() => recorded(auth.db, "reveals", profileId, "eks-001"))
    .toBe(1);

  await answer(page, "2");
  await chip(page, "Proveri").click();
  const field = fields(page).first();
  await expect(field).toHaveJSProperty("readOnly", true);
  await expect(box(field)).toHaveClass(/bg-data-tint/);
  await expect(status(page)).toHaveText("Prikazan rezultat");
  await expectLocked(page);
  expect(await recorded(auth.db, "attempts", profileId, "eks-001")).toBe(0);
});

test("a second right answer sent from another page is not recorded", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await page.goto(at("/bank/eks-001"));
  await page.waitForFunction(() => customElements.get("math-field"));
  const other = await page.context().newPage();
  await other.goto(at("/bank/eks-001"));
  await answer(other, "2");
  await chip(other, "Proveri").click();
  await expect(status(other)).toHaveText("Tačno");
  await expect
    .poll(() => recorded(auth.db, "attempts", profileId, "eks-001"))
    .toBe(1);

  await answer(page, "2");
  await chip(page, "Proveri").click();
  await expect(status(page)).toHaveText("Tačno");
  await expect(box(fields(page).first())).toHaveClass(/bg-success-tint/);
  await expectLocked(page);
  expect(await recorded(auth.db, "attempts", profileId, "eks-001")).toBe(1);
});

const field = (page: Page) => page.locator("math-field:visible");

const row = (page: Page) =>
  page.getByRole("complementary").locator('a[data-id="eks-001"]');

const kept = (page: Page) =>
  page.waitForResponse((response) =>
    (response.request().postData() ?? "").includes(`"taskId":"eks-001"`),
  );

async function openOther(page: Page) {
  await page
    .getByRole("complementary")
    .locator("a[data-id]:not([aria-current])")
    .first()
    .click();
  await expect(page).not.toHaveURL(/eks-001$/);
  await expect(field(page).first()).toBeVisible();
}

const setVisibility = (page: Page, state: DocumentVisibilityState) =>
  page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);

const returns = [
  {
    way: "a link",
    leave: openOther,
    comeBack: (page: Page) => row(page).click(),
  },
  {
    way: "Back",
    leave: openOther,
    comeBack: (page: Page) => page.goBack(),
  },
  {
    way: "its browser tab",
    leave: (page: Page) => setVisibility(page, "hidden"),
    comeBack: (page: Page) => setVisibility(page, "visible"),
  },
];

const backdate = async (db: Client, profileId: string, minutes: number) => {
  for (const change of [
    "attempts set created_at = created_at - $2 * interval '1 minute'",
    "reveals set created_at = created_at - $2 * interval '1 minute'",
    "task_sessions set started_at = started_at - $2 * interval '1 minute', last_seen_at = last_seen_at - $2 * interval '1 minute'",
  ])
    await db.query(`update ${change} where profile_id = $1`, [
      profileId,
      minutes,
    ]);
};

async function expectOpen(page: Page) {
  await expect(field(page)).toHaveJSProperty("value", "");
  await expect(field(page)).toHaveJSProperty("readOnly", false);
  await expect(chip(page, "Proveri")).toBeVisible();
  await expect(chip(page, hints)).toBeVisible();
  await expect(chip(page, "Rezultat")).toBeVisible();
  await expect(chip(page, "Rešenje")).toBeVisible();
  await expect(page.getByText("Tačno", { exact: true })).toBeHidden();
}

for (const { way, leave, comeBack } of returns) {
  const away = async (
    page: Page,
    db: Client,
    profileId: string,
    minutes: number,
  ) => {
    await leave(page);
    await backdate(db, profileId, minutes);
    const saved = kept(page);
    await comeBack(page);
    await saved;
    await page.waitForTimeout(secondMs / 2);
  };

  test(`a task solved or revealed two hours ago opens anew through ${way}`, async ({
    page,
    auth,
  }) => {
    const { profileId } = await auth.signIn();
    await page.goto(at("/bank/eks-001"));
    await answer(page, "2");
    await chip(page, "Proveri").click();
    await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
    await expect(row(page)).toContainText("tačno");
    await away(page, auth.db, profileId, 120);
    await expectOpen(page);

    await chip(page, "Rešenje").click();
    await expect
      .poll(() => recorded(auth.db, "reveals", profileId, "eks-001"))
      .toBe(1);
    await expect(field(page)).toHaveJSProperty("readOnly", true);
    await away(page, auth.db, profileId, 120);
    await expectOpen(page);

    await field(page).click();
    await field(page).pressSequentially("2");
    await chip(page, "Proveri").click();
    await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
    expect(await recorded(auth.db, "attempts", profileId, "eks-001")).toBe(2);
  });

  test(`typed text and a recent verdict stay through ${way}`, async ({
    page,
    auth,
  }) => {
    const { profileId } = await auth.signIn();
    await page.goto(at("/bank/eks-001"));
    await chip(page, "Nagoveštaj 1/2").click();
    await answer(page, "3");
    await away(page, auth.db, profileId, 120);
    await expect(field(page)).toHaveJSProperty("value", "3");
    await expect(chip(page, "Nagoveštaj 2/2")).toBeVisible();

    await chip(page, "Proveri").click();
    await expect(page.getByText("Nije tačno")).toBeVisible();
    await away(page, auth.db, profileId, 2);
    await expect(field(page)).toHaveJSProperty("value", "3");
    await expect(page.getByText("Nije tačno")).toBeVisible();

    await field(page).click();
    await page.keyboard.press("End");
    await field(page).pressSequentially("45");
    await expect(page.getByText("Nije tačno")).toBeHidden();
    await away(page, auth.db, profileId, 120);
    await expect(field(page)).toHaveJSProperty("value", "345");
  });
}

test("text typed before the server opens the next session stays", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await page.goto(at("/bank/eks-001"));
  await answer(page, "3");
  await chip(page, "Proveri").click();
  await expect(page.getByText("Nije tačno")).toBeVisible();
  await setVisibility(page, "hidden");
  await backdate(auth.db, profileId, 120);
  const release = await holdActions(page);
  const saved = kept(page);
  await setVisibility(page, "visible");
  await field(page).click();
  await page.keyboard.press("End");
  await field(page).pressSequentially("45");
  release();
  await saved;
  await page.waitForTimeout(secondMs / 2);
  await expect(field(page)).toHaveJSProperty("value", "345");
});

async function openUnsavedSolution(page: Page) {
  const reveals = await failFirstReveal(page);
  await chip(page, "Rešenje").click();
  await expect.poll(() => reveals.sent).toBe(1);
  await expect(field(page)).toHaveJSProperty("readOnly", true);
  await setVisibility(page, "hidden");
  return reveals;
}

async function showAgain(page: Page) {
  const saved = kept(page);
  await setVisibility(page, "visible");
  await saved;
  await page.waitForTimeout(secondMs / 2);
}

test("a solution whose save failed stays in the sitting that opened it", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await page.goto(at("/bank/eks-001"));
  await answer(page, "3");
  await chip(page, "Proveri").click();
  await expect(page.getByText("Nije tačno")).toBeVisible();
  const reveals = await openUnsavedSolution(page);
  await backdate(auth.db, profileId, 120);
  await page.clock.setSystemTime(Date.now() + 2 * hourMs);
  await showAgain(page);
  await expectOpen(page);

  await field(page).click();
  await field(page).pressSequentially("2");
  await chip(page, "Proveri").click();
  await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
  expect(await recorded(auth.db, "attempts", profileId, "eks-001")).toBe(2);
  expect(await recorded(auth.db, "reveals", profileId, "eks-001")).toBe(0);
  expect(reveals.sent).toBe(1);
});

test("a solution whose save failed is stored when the page is shown in the same sitting", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await page.goto(at("/bank/eks-001"));
  await page.waitForLoadState("networkidle");
  await openUnsavedSolution(page);
  await backdate(auth.db, profileId, 2);
  await showAgain(page);
  await expect
    .poll(() => recorded(auth.db, "reveals", profileId, "eks-001"))
    .toBe(1);
  await expect(field(page)).toHaveJSProperty("value", "2");
  await expect(field(page)).toHaveJSProperty("readOnly", true);
  await expect(chip(page, "Rešenje")).toBeHidden();
});

test("a task solved two hours ago opens anew after Back over four tasks", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await page.goto(at("/bank/eks-001"));
  await answer(page, "2");
  await chip(page, "Proveri").click();
  await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
  await expect(row(page)).toContainText("tačno");
  const passed = [page.url()];
  for (const label of [
    "Kompleksni brojevi",
    "Kvadratna jednačina i Vijetove formule",
    "Logaritmi",
    "Trigonometrija",
  ]) {
    await page.getByLabel("Tema").selectOption({ label });
    await expect(page).not.toHaveURL(passed.at(-1) ?? "");
    await expect(chip(page, "Proveri")).toBeVisible();
    passed.push(page.url());
  }
  await backdate(auth.db, profileId, 120);
  const saved = kept(page);
  for (const url of passed.slice(0, -1).reverse()) {
    await page.goBack();
    await expect(page).toHaveURL(url);
  }
  await saved;
  await page.waitForTimeout(secondMs / 2);
  await expectOpen(page);
});

test("a state restored from another tab stays after Back", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await page.goto(at("/bank/eks-001"));
  await page.waitForLoadState("networkidle");
  await seedAttempt(auth.db, profileId, "eks-001", true);
  await answer(page, "2");
  await chip(page, "Proveri").click();
  await expect(page.getByText("Tačno", { exact: true })).toBeVisible();

  await openOther(page);
  const saved = kept(page);
  await page.goBack();
  await saved;
  await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
  await expect(field(page)).toHaveJSProperty("readOnly", true);
});

test("an answer that follows a reveal in the same sitting does not make a task solved", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  await seedReveal(auth.db, profileId, "eks-001", "answer", 7);
  await seedAttempt(auth.db, profileId, "eks-001", true, 7, true);
  await seedReveal(auth.db, profileId, "fun-002", "answer", 10);
  await seedAttempt(auth.db, profileId, "fun-002", true, 7);
  const card = (id: string) =>
    page.getByRole("main").locator(`a[href$="/bank/${id}"]`);

  await page.goto(at("/bank?status=solved"));
  await expect(card("fun-002").first()).toBeVisible();
  await expect(card("eks-001")).toHaveCount(0);

  await page.goto(at("/bank/eks-001"));
  await expect(
    page.getByRole("complementary").locator("a[data-id][aria-current=page]"),
  ).toBeVisible();
  await expect(page.getByText("rešen ranije")).toHaveCount(0);
});
