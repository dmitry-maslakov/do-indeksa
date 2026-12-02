import { answer, at, expect, test } from "./fixtures";

const twoDays = "49:00:00";

test("a test left with answers asks first and continues without the time away", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto(at("/variants/ftn-p1-2025"));
  const rail = page.getByRole("complementary", { name: "Zadaci" });
  await answer(page, "2");
  await expect(rail.getByText("Odgovoreno 1 od 10")).toBeVisible();
  await page.clock.fastForward(twoDays);
  await page.reload();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("Test je započet pre 2 dana");
  await expect(dialog).toContainText("Odgovoreno 1 od 10");
  await dialog.getByRole("button", { name: "Nastavi" }).click();
  await expect(dialog).toBeHidden();
  await expect(rail.getByText("Odgovoreno 1 od 10")).toBeVisible();
  await expect(rail.getByText("Preostalo vreme")).toBeVisible();
  await expect(page.getByRole("timer")).toHaveText(/^3:5\d:\d\d$/);
  await page.reload();
  await expect(rail.getByText("Odgovoreno 1 od 10")).toBeVisible();
  await expect(page.getByRole("alertdialog")).toBeHidden();
});

test("a test left open on a sleeping computer asks when it wakes", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto(at("/variants/ftn-p1-2025"));
  const rail = page.getByRole("complementary", { name: "Zadaci" });
  await answer(page, "2");
  await expect(rail.getByText("Odgovoreno 1 od 10")).toBeVisible();
  await page.clock.fastForward(twoDays);
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("Test je započet pre 2 dana");
  const saved = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().includes("/variants/"),
  );
  await dialog.getByRole("button", { name: "Nastavi" }).click();
  await saved;
  await page.reload();
  await expect(rail.getByText("Odgovoreno 1 od 10")).toBeVisible();
  await expect(page.getByRole("timer")).toHaveText(/^3:5\d:\d\d$/);
  await expect(dialog).toBeHidden();
});

test("a test left with answers starts over on every device", async ({
  page,
  auth,
}) => {
  const { profileId } = await auth.signIn();
  const drafts = async () => {
    const { rows } = await auth.db.query(
      `select draft -> 'answers' as answers from test_sessions
       where profile_id = $1 and draft is not null`,
      [profileId],
    );
    return rows.map((row) => row.answers[0][0]);
  };
  await page.clock.install();
  await page.goto(at("/variants/ftn-p1-2025"));
  const rail = page.getByRole("complementary", { name: "Zadaci" });
  await answer(page, "2");
  await expect.poll(drafts).toEqual(["2"]);
  await page.clock.fastForward(twoDays);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "Počni iznova" }).click();
  await expect.poll(drafts).toEqual([]);
  await expect(rail.getByText("Odgovoreno 0 od 10")).toBeVisible();
  await expect(page.getByRole("timer")).toHaveText(/^(4:00:00|3:59:\d\d)$/);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(rail.getByText("Odgovoreno 0 od 10")).toBeVisible();
  await expect(page.getByRole("alertdialog")).toBeHidden();
});

test("a test left without answers starts fresh", async ({ page }) => {
  await page.clock.install();
  await page.goto(at("/variants/ftn-p1-2025"));
  const rail = page.getByRole("complementary", { name: "Zadaci" });
  await page.getByRole("button", { name: "Sledeći" }).click();
  await expect(page.getByText("Zadatak 2 · 6 bodova")).toBeVisible();
  await page.clock.fastForward(twoDays);
  await page.reload();
  await expect(page.getByText("Zadatak 1 · 6 bodova")).toBeVisible();
  await expect(rail.getByText("Preostalo vreme")).toBeVisible();
  await expect(page.getByRole("timer")).toHaveText(/^(4:00:00|3:59:\d\d)$/);
  await expect(page.getByRole("alertdialog")).toBeHidden();
});
