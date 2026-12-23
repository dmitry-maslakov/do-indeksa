import type { Page } from "@playwright/test";
import { dayMs, secondMs } from "@/lib/dates";
import { check } from "./answer-field";
import {
  answer,
  at,
  expect,
  finish,
  hydrated,
  overflow,
  test,
} from "./fixtures";

test.skip(
  process.env.CONTENT_DIR === "bank",
  "options are checked on the public sample tasks",
);

const option = (page: Page, role: "radio" | "checkbox", letter: string) =>
  page.getByRole(role, { name: new RegExp(`^${letter}`) });

const picked = (page: Page) =>
  page
    .locator("input[name=answer]")
    .evaluateAll((inputs) =>
      inputs.map((input) => (input as HTMLInputElement).value),
    );

test("one option is picked by click or letter and checked with Enter", async ({
  page,
  errors,
}) => {
  await page.goto(at("/bank/log-002"));
  const group = page.getByRole("radiogroup", { name: "Odgovor" });
  await expect(group).toHaveAccessibleDescription("Jedan odgovor je tačan.");
  await expect(option(page, "radio", "A")).toHaveAccessibleName(
    "A (1+2a)/(2+a)",
  );

  await option(page, "radio", "B").click();
  expect(await picked(page)).toEqual(["B"]);
  await check(page);
  await expect(page.getByText("Nije tačno", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Izaberi drugi odgovor i proveri ponovo."),
  ).toBeVisible();

  await page.keyboard.press("a");
  await expect(option(page, "radio", "A")).toBeChecked();
  await expect(option(page, "radio", "A")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
  await expect(group).toHaveAttribute("aria-readonly", "true");
  expect(errors).toEqual([]);
});

test("letters pick an option after a test is left with its question open", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto(at("/variants"));
  await hydrated(page);
  await page.locator(`main a[href="${at("/variants/ftn-p1-2025")}"]`).click();
  await answer(page, "2");
  await expect(page.getByText("Odgovoreno 1 od 10")).toBeVisible();
  await page.clock.fastForward(2 * dayMs);
  await expect(page.getByRole("alertdialog")).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/\/variants$/);
  await page.getByRole("link", { name: "Zadaci", exact: true }).click();
  await page.locator(`main a[href="${at("/bank/log-002")}"]`).click();
  await expect(option(page, "radio", "B")).toBeVisible();
  await page.keyboard.press("b");
  await expect(option(page, "radio", "B")).toBeChecked();
});

test("a picked option stands out in forced colours", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto(at("/bank/log-002"));
  await option(page, "radio", "B").click();
  const letter = (name: string) =>
    option(page, "radio", name).getByText(name, { exact: true });
  await expect(letter("B")).toHaveCSS("outline-style", "solid");
  await expect(letter("A")).toHaveCSS("outline-style", "none");
});

test("Enter checks the next option while the page still refreshes", async ({
  page,
}) => {
  await page.addInitScript((delay) => {
    const { fetch } = window;
    window.fetch = async (input, init) => {
      const response = await fetch(input, init);
      if (!new Headers(init?.headers).has("next-action")) return response;
      const decoder = new TextDecoder();
      const body = response.body?.pipeThrough(
        new TransformStream<Uint8Array, Uint8Array>({
          transform: async (chunk, controller) => {
            controller.enqueue(chunk);
            if (decoder.decode(chunk).includes('"outcomes"'))
              await new Promise((resolve) => setTimeout(resolve, delay));
          },
        }),
      );
      return new Response(body, response);
    };
  }, 2 * secondMs);
  await page.goto(at("/bank/log-002"));
  await option(page, "radio", "B").click();
  await check(page);
  await expect(page.getByText("Nije tačno", { exact: true })).toBeVisible();
  await page.keyboard.press("a");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
});

test("the focused option has an outline", async ({ page }) => {
  await page.goto(at("/bank/log-002"));
  await option(page, "radio", "B").click();
  await expect(option(page, "radio", "B")).toHaveCSS("outline-style", "none");
  await page.keyboard.press("ArrowUp");
  const first = option(page, "radio", "A");
  await expect(first).toBeFocused();
  await expect(first).toHaveCSS("outline-style", "solid");
  await expect(first).toHaveCSS("outline-width", "2px");
});

test("a long option scrolls inside its row", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(at("/bank/log-002"));
  const long = option(page, "radio", "D");
  await expect(long).toBeVisible();
  expect(
    await long.evaluate((row) => row.scrollWidth - row.clientWidth),
  ).toBeGreaterThan(0);
  expect(await overflow(page)).toBe(0);

  await long.click();
  await expect(long).toBeChecked();
  await expect(long).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Proveri" })).toBeFocused();
});

test("several options are marked and the marks are counted", async ({
  page,
}) => {
  await page.goto(at("/bank/fun-003"));
  const group = page.getByRole("group", { name: "Odgovor" });
  await expect(group).toHaveAccessibleDescription(
    "Tačnih odgovora može biti više. Označi sve tačne.",
  );

  for (const letter of ["A", "C", "D"])
    await option(page, "checkbox", letter).click();
  expect(await picked(page)).toEqual(["A", "", "C", "D", ""]);
  await check(page);
  await expect(
    page.getByText("Označeno tačnih: 2 od 3, netačnih: 1."),
  ).toBeVisible();

  await page.keyboard.press("c");
  await page.keyboard.press("b");
  await expect(option(page, "checkbox", "C")).not.toBeChecked();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
});

test("a test scores options in proportion and shows them in the review", async ({
  page,
}) => {
  await page.goto(at("/variants/set-log-002.fun-003"));
  await option(page, "radio", "A").click();
  await page.getByRole("button", { name: "Sledeći zadatak" }).click();
  for (const letter of ["a", "b", "d", "e"]) await page.keyboard.press(letter);
  await expect(option(page, "checkbox", "E")).toBeChecked();
  await finish(page);

  await expect(page).toHaveURL(/\/review\/[0-9a-f]{8}$/);
  await expect(page.getByText("10,8")).toBeVisible();
  await page.getByRole("button", { name: /Analiza funkcije/ }).click();
  const task = page.getByRole("article");
  await expect(task).toContainText("4,8 od 6");
  await expect(task.getByText("označeno, netačno")).toBeVisible();
  await expect(task.getByText("označeno, tačno")).toHaveCount(3);
});

test("blank answers of an etf test are marked as unknown before the finish", async ({
  page,
}) => {
  await page.goto("/etf/math/variants/etf-math-mix-1");
  await option(page, "radio", "C").click();
  await page.getByRole("button", { name: "Sledeći zadatak" }).click();
  await option(page, "radio", "A").click();
  await page.getByRole("button", { name: "Završi test" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("Bez odgovora su 2 zadatka");
  await dialog
    .getByRole("button", { name: "Označi ta 2 kao „Ne znam“" })
    .click();
  await expect(dialog).not.toContainText("Bez odgovora");
  await dialog.getByRole("button", { name: "Završi test" }).click();

  await expect(page).toHaveURL(/\/etf\/math\/review\/[0-9a-f]{8}$/);
  await expect(page.getByText(/^2\s*od 20 poena$/)).toBeVisible();
  for (const count of ["1 tačno", "1 netačno", "2 ne znam"])
    await expect(page.getByText(count, { exact: true })).toBeVisible();
});

test("a task with an answer and options is written in practice", async ({
  page,
}) => {
  await page.goto(at("/bank/eks-002"));
  await answer(page, "1");
  await expect(page.getByRole("radio")).toHaveCount(0);
  await check(page);
  await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator("math-field[read-only]")).toBeVisible();
});

test("a task with an answer and options is written in a written test", async ({
  page,
}) => {
  await page.goto(at("/variants/set-eks-002"));
  await answer(page, "1");
  await expect(page.getByRole("radio")).toHaveCount(0);
  await finish(page);
  await expect(page).toHaveURL(/\/review\/[0-9a-f]{8}$/);
  await expect(page.getByRole("article")).toContainText("6 od 6");
});
