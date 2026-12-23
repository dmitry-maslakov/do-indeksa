import type { Page, Response } from "@playwright/test";
import {
  answer,
  at,
  expect,
  finish,
  fromOldRelease,
  guestToken,
  hydrated,
  test,
} from "./fixtures";

const offline = "Nema internet veze.";
const updated = "Sajt je ažuriran. Osveži stranicu.";

test("checking an answer offline says why it failed", async ({
  page,
  context,
}) => {
  await page.goto(at("/bank/eks-001"));
  await answer(page, "2");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Proveri" }).click();
  await expect(page.getByText(offline)).toBeVisible();
  await context.setOffline(false);
  await page.getByRole("button", { name: "Proveri" }).click();
  await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
  await expect(page.getByText(offline)).toBeHidden();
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

test("a report that was not sent keeps its text", async ({ page, context }) => {
  await page.goto(at("/bank/eks-001"));
  await hydrated(page);
  await page.getByText("Prijavi grešku u zadatku").click();
  const kind = page.getByLabel("Šta nije u redu");
  const message = page.getByLabel("Opiši ukratko");
  const send = page.getByRole("button", { name: "Pošalji" });
  await kind.selectOption({ label: "Pogrešan rezultat" });
  await message.fill("Rezultat je 3.");
  await context.setOffline(true);
  await send.click();
  await expect(page.getByText(offline)).toBeVisible();
  await expect(send).toBeEnabled();
  await expect(kind).toHaveValue("answer");
  await expect(message).toHaveValue("Rezultat je 3.");
  await context.setOffline(false);
  const sent = page.waitForRequest((request) => request.method() === "POST");
  await send.click();
  expect((await sent).postData()).toContain("Rezultat je 3.");
  await expect(page.getByText("Hvala! Pogledaćemo zadatak.")).toBeVisible();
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
      await page.route("**/_next/static/chunks/*.js*", async (route) => {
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

test("the hints and the solution open offline", async ({ page, context }) => {
  await page.goto(at("/bank/eks-001"));
  await page.waitForFunction(() => customElements.get("math-field"));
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

test("finishing a test offline keeps it open", async ({ page, context }) => {
  const submit = page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Završi test" });
  await page.goto(at("/variants/ftn-p1-2025"));
  await page.getByRole("timer").waitFor();
  await context.setOffline(true);
  await finish(page);
  await expect(page.getByText("Test nije predat.")).toBeVisible();
  await context.setOffline(false);
  await submit.click();
  await expect(page).toHaveURL(/\/review\/[0-9a-f]{8}$/);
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
  const sessionToken = async () =>
    (await context.cookies()).find(
      ({ name }) => name === "better-auth.session_token",
    )?.value;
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
