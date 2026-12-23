import { answer, at, expect, finish, hydrated, test } from "./fixtures";

const offline = "Nema internet veze.";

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
