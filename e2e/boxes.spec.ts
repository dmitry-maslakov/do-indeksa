import type { Locator, Page } from "@playwright/test";
import { at, expect, test } from "./fixtures";

test.skip(
  process.env.CONTENT_DIR === "bank",
  "the boxes are checked on the public sample tasks",
);

const fields = (page: Page) => page.locator("math-field");

const textOf = (box: Locator) =>
  box.evaluate((el) => (el as HTMLElement & { value: string }).value);

const sent = (page: Page, part = 0) =>
  page.locator("input[name=answer]").nth(part);

async function enter(page: Page, box: Locator, text: string) {
  await expect(async () => {
    await box.click();
    await expect(box).toBeFocused({ timeout: 500 });
  }).toPass();
  await page.keyboard.type(text);
}

const check = (page: Page) =>
  page.getByRole("button", { name: "Proveri" }).click();

const paste = (box: Locator, text: string) =>
  box.evaluate((el, text) => {
    const data = new DataTransfer();
    data.setData("text/plain", text);
    el.shadowRoot?.querySelector(".ML__keyboard-sink")?.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: data,
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    );
  }, text);

const shades = (box: Locator) =>
  box.evaluate((el) =>
    Object.fromEntries(
      [...(el.shadowRoot?.querySelectorAll(".ML__cmr") ?? [])].map((glyph) => [
        glyph.textContent,
        getComputedStyle(glyph).color,
      ]),
    ),
  );

async function open(page: Page, path: string) {
  await page.goto(at(path));
  await page.waitForFunction(() => customElements.get("math-field"));
}

test.describe("a list of values", () => {
  test.beforeEach(async ({ page }) => open(page, "/bank/log-001"));

  test("starts with one box and keeps a comma between digits decimal", async ({
    page,
  }) => {
    await expect(fields(page)).toHaveCount(1);
    await enter(page, fields(page).first(), "1,5");
    await expect(fields(page)).toHaveCount(1);
    await expect(sent(page)).toHaveValue("1{,}5");
  });

  test("reads 1,4 as one number with a quiet comma and checks it so", async ({
    page,
  }) => {
    await enter(page, fields(page).first(), "1,4");
    await expect(fields(page)).toHaveCount(1);
    await expect(sent(page)).toHaveValue("1{,}4");
    const { "1": digit, ",": comma } = await shades(fields(page).first());
    expect(comma).not.toBe(digit);
    await check(page);
    await expect(page.getByText("Nije tačno", { exact: true })).toBeVisible();
  });

  test("lays out a pasted 1, 4 as two roots and a pasted 1,4 as one number", async ({
    page,
  }) => {
    await enter(page, fields(page).first(), "");
    await paste(fields(page).first(), "1, 4");
    await expect(fields(page)).toHaveCount(2);
    await expect(sent(page)).toHaveValue("1;4");
    await page.reload();
    await page.waitForFunction(() => customElements.get("math-field"));
    await enter(page, fields(page).first(), "");
    await paste(fields(page).first(), "1,4");
    await expect(fields(page)).toHaveCount(1);
    await expect(sent(page)).toHaveValue("1{,}4");
  });

  test("opens the next box at a comma and a space, at ; and at the plus", async ({
    page,
  }) => {
    await enter(page, fields(page).first(), "1,5, 2");
    await expect(fields(page)).toHaveCount(2);
    await expect(sent(page)).toHaveValue("1{,}5;2");
    await expect(fields(page).nth(1)).toBeFocused();

    await page.keyboard.type(";3");
    await expect(fields(page)).toHaveCount(3);
    await expect(sent(page)).toHaveValue("1{,}5;2;3");

    await page.getByRole("button", { name: "još jedno" }).first().click();
    await expect(fields(page)).toHaveCount(4);
    await expect(fields(page).nth(3)).toBeFocused();
  });

  test("leaves a fraction at a comma instead of trapping the cursor", async ({
    page,
  }) => {
    await enter(page, fields(page).first(), "1/2, 3");
    await expect(sent(page)).toHaveValue("\\frac12;3");
    await page.reload();
    await page.waitForFunction(() => customElements.get("math-field"));
    await enter(page, fields(page).first(), "1/2;3");
    await expect(sent(page)).toHaveValue("\\frac12;3");
    await expect(fields(page)).toHaveCount(2);
  });

  test("opens the next box at a comma after a letter, a root or a bracket", async ({
    page,
  }) => {
    await enter(page, fields(page).first(), "2pi, 3");
    await expect(sent(page)).toHaveValue("2\\pi;3");
    await expect(fields(page)).toHaveCount(2);
    await page.keyboard.type(", (1+2),4");
    await expect(fields(page)).toHaveCount(4);
    await expect(sent(page)).toHaveValue("2\\pi;3;\\left(1+2\\right);4");
  });

  for (const [typed, value] of [
    ["1,-2", "1;-2"],
    ["2,sqrt3", "2;\\sqrt3"],
    ["2,x", "2;x"],
    ["1,(2+3)", "1;\\left(2+3\\right)"],
  ] as const)
    test(`keeps the key after the comma in ${typed}`, async ({ page }) => {
      await enter(page, fields(page).first(), typed);
      await expect(sent(page)).toHaveValue(value);
    });

  test("keeps a symbol key pressed or a text pasted after the comma", async ({
    page,
  }) => {
    await enter(page, fields(page).first(), "4,");
    await page.getByRole("button", { name: "√", exact: true }).click();
    await page.keyboard.type("2;5,");
    await paste(fields(page).last(), "3x");
    await expect(sent(page)).toHaveValue("4;\\sqrt2;5;3x");
  });

  test("removes an empty box at Backspace and goes back to the one before", async ({
    page,
  }) => {
    await enter(page, fields(page).first(), "4;");
    await expect(fields(page)).toHaveCount(2);
    await page.keyboard.press("Backspace");
    await expect(fields(page)).toHaveCount(1);
    await expect(fields(page).first()).toBeFocused();
    await expect(sent(page)).toHaveValue("4");
  });

  test("sends no solution as an empty set and takes it back", async ({
    page,
  }) => {
    await enter(page, fields(page).first(), "4");
    await page.getByRole("button", { name: "∅ nema rešenja" }).click();
    await expect(fields(page)).toHaveCount(0);
    await expect(sent(page)).toHaveValue("\\emptyset");
    await page.getByRole("button", { name: "Obriši „nema rešenja“" }).click();
    await expect(fields(page)).toHaveCount(1);
    await expect(sent(page)).toHaveValue("");
  });

  test("checks both roots, the second typed with the root key", async ({
    page,
  }) => {
    await enter(page, fields(page).first(), "4;");
    await page.getByRole("button", { name: "√", exact: true }).click();
    await page.keyboard.type("2");
    await expect(sent(page)).toHaveValue("4;\\sqrt2");
    await check(page);
    await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
    await expect(fields(page).first()).toHaveAttribute("read-only", "");
  });

  test("checks at Enter from any box", async ({ page }) => {
    await enter(page, fields(page).first(), "4;");
    await page.getByRole("button", { name: "√", exact: true }).click();
    await page.keyboard.type("2");
    await fields(page).first().click();
    await expect(fields(page).first()).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
  });

  test("puts the cursor in the last box when the empty part of the frame is clicked", async ({
    page,
  }) => {
    await enter(page, fields(page).first(), "4;3");
    await fields(page).first().click();
    await expect(fields(page).first()).toBeFocused();
    const frame = page.locator("[data-field]").first();
    const { width, height } = (await frame.boundingBox()) ?? {
      width: 0,
      height: 0,
    };
    await frame.click({ position: { x: width - 40, y: height / 2 } });
    await expect(fields(page).last()).toBeFocused();
  });

  test("takes the symbol row away once the answer is shown or checked", async ({
    page,
  }) => {
    const tray = page.locator("button", { hasText: "∅ nema rešenja" });
    await expect(tray).toHaveCount(1);
    await enter(page, fields(page).first(), "4;");
    await page.getByRole("button", { name: "√", exact: true }).click();
    await page.keyboard.type("2");
    await check(page);
    await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
    await expect(tray).toHaveCount(0);
    await expect(sent(page)).toHaveValue("4;\\sqrt2");
  });

  test("shows the result in the boxes, read only", async ({ page }) => {
    await page.getByRole("button", { name: "Rezultat" }).click();
    await expect(fields(page)).toHaveCount(2);
    await expect(fields(page).first()).toHaveAttribute("read-only", "");
    await expect(fields(page).last()).toHaveAttribute("read-only", "");
    expect(await textOf(fields(page).first())).toBe("4");
    expect(await textOf(fields(page).last())).toBe("\\sqrt{2}");
  });

  test("marks the box that cannot be read and says why", async ({ page }) => {
    await enter(page, fields(page).first(), "4;1/");
    await check(page);
    const problem = page.getByRole("alert").filter({ hasText: "Razlomak" });
    await expect(problem).toContainText("nije dovršen");
    await expect(fields(page).first()).not.toHaveAttribute("data-invalid");
    await expect(fields(page).nth(1)).toHaveAttribute("data-invalid", "");
    await enter(page, fields(page).nth(1), "2");
    await expect(problem).toBeHidden();
    await expect(fields(page).nth(1)).not.toHaveAttribute("data-invalid");
  });
});

test.describe("an interval", () => {
  test.beforeEach(async ({ page }) => open(page, "/bank/eks-003"));

  test("is typed as on paper into its boxes and checked", async ({ page }) => {
    await enter(page, fields(page).first(), "");
    await page.getByRole("button", { name: "−∞" }).click();
    await page.keyboard.type(";0)U2;");
    await page.getByRole("button", { name: "+∞" }).click();
    await expect(fields(page)).toHaveCount(4);
    await expect(sent(page)).toHaveValue("(-\\infty;0)\\cup(2;+\\infty)");
    await check(page);
    await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
  });

  test("splits a pair typed in one go with a bare comma into its two ends", async ({
    page,
  }) => {
    await enter(page, fields(page).first(), "[0,2]");
    await expect(fields(page)).toHaveCount(2);
    await expect(sent(page)).toHaveValue("[0;2]");
    await expect(fields(page).last()).toBeFocused();
    await page.keyboard.type("U(3,4)");
    await expect(fields(page)).toHaveCount(4);
    await expect(sent(page)).toHaveValue("[0;2]\\cup(3;4)");
  });

  for (const [typed, value] of [
    ["(1;2(3+1))", "(1;2\\left(3+1\\right))"],
    ["(1;(1+sqrt5)/2)", "(1;\\frac{\\left(1+\\sqrt5\\right)}{2})"],
    ["((1+sqrt5)/2;3)", "(\\frac{\\left(1+\\sqrt5\\right)}{2};3)"],
    ["(1+sqrt5)/2;3)", "(\\frac{\\left(1+\\sqrt5\\right)}{2};3)"],
    ["[0;(log2 3)^2)", "[0;\\left(\\log_23\\right)^2)"],
    ["(0,(1+2)]", "(0;\\left(1+2\\right)]"],
    ["((1+sqrt5)/2,3)", "(\\frac{\\left(1+\\sqrt5\\right)}{2};3)"],
  ] as const)
    test(`keeps the inner parentheses of ${typed}`, async ({ page }) => {
      await enter(page, fields(page).first(), typed);
      await expect(sent(page)).toHaveValue(value);
    });

  test("takes square brackets typed with Alt", async ({ page }) => {
    await enter(page, fields(page).first(), "");
    await page.keyboard.press("Alt+[");
    await page.keyboard.type("1;2");
    await page.keyboard.press("Control+Alt+]");
    await expect(sent(page)).toHaveValue("[1;2]");
  });

  test("keeps a name typed right after the comma", async ({ page }) => {
    await enter(page, fields(page).first(), "(0,pi)");
    await expect(sent(page)).toHaveValue("(0;\\pi)");
  });

  for (const [typed, value] of [
    ["[0;2,]", "[0;2]"],
    ["(0;(1+2,)]", "(0;\\left(1+2\\right)]"],
  ] as const)
    test(`keeps the bracket typed after the comma in ${typed}`, async ({
      page,
    }) => {
      await enter(page, fields(page).first(), typed);
      await expect(sent(page)).toHaveValue(value);
    });

  test("closes the piece whose end the comma follows", async ({ page }) => {
    await enter(page, fields(page).first(), "0;2U3;4");
    await enter(page, fields(page).nth(1), "");
    await page.keyboard.press("End");
    await page.keyboard.type(",]");
    await expect(sent(page)).toHaveValue("(0;2]\\cup(3;4)");
    await expect(fields(page).nth(1)).toBeFocused();
  });

  test("keeps an infinite end pressed after the comma", async ({ page }) => {
    await enter(page, fields(page).first(), "[0,");
    await page.getByRole("button", { name: "+∞" }).click();
    await page.keyboard.type(")");
    await expect(sent(page)).toHaveValue("[0;+\\infty)");
  });

  test("lays out an interval pasted as text", async ({ page }) => {
    await enter(page, fields(page).first(), "1");
    await paste(fields(page).first(), "x\\in(-∞,-1)∪[0,1)");
    await expect(fields(page)).toHaveCount(4);
    await expect(sent(page)).toHaveValue("(-\\infty;-1)\\cup[0;1)");
  });

  test("changes a bracket by a click and keeps an infinite end round", async ({
    page,
  }) => {
    await enter(page, fields(page).first(), "0;1");
    const left = page.getByRole("button", { name: /Leva zagrada/ });
    const right = page.getByRole("button", { name: /Desna zagrada/ });
    await left.click();
    await expect(left).toHaveAttribute("aria-pressed", "true");
    await right.click();
    await expect(sent(page)).toHaveValue("[0;1]");
    await enter(page, fields(page).first(), "");
    await page.keyboard.press("Backspace");
    await page.getByRole("button", { name: "−∞" }).click();
    await expect(sent(page)).toHaveValue("(-\\infty;1]");
    await expect(left).toBeDisabled();
  });

  test("adds a piece, an isolated point and no solution", async ({ page }) => {
    await enter(page, fields(page).first(), "0;1");
    await page.getByRole("button", { name: "∪ interval" }).click();
    await expect(fields(page)).toHaveCount(4);
    await expect(fields(page).nth(2)).toBeFocused();
    await page.getByRole("button", { name: "{a} tačka" }).click();
    await expect(fields(page)).toHaveCount(5);
    await page.keyboard.type("7");
    await expect(sent(page)).toHaveValue("(0;1)\\cup(;)\\cup\\{7\\}");
    await page.getByRole("button", { name: "∅", exact: true }).click();
    await expect(sent(page)).toHaveValue("\\emptyset");
  });

  test("says which end of the interval is empty", async ({ page }) => {
    await enter(page, fields(page).first(), "0");
    await check(page);
    await expect(
      page.getByRole("alert").filter({ hasText: "Kraj intervala je prazan" }),
    ).toBeVisible();
    await expect(fields(page).nth(1)).toHaveAttribute("data-invalid", "");
  });

  test("says that a decimal comma swallowed the next end", async ({ page }) => {
    await enter(page, fields(page).first(), "0,5");
    await check(page);
    const problem = page
      .getByRole("alert")
      .filter({ hasText: "Zarez iza cifre je decimalni" });
    await expect(problem).toBeVisible();
    await expect(fields(page).first()).toHaveAttribute("data-invalid", "");
  });

  test("shows the result as an interval in boxes", async ({ page }) => {
    await page.getByRole("button", { name: "Rezultat" }).click();
    await expect(fields(page)).toHaveCount(4);
    const texts = await fields(page).evaluateAll((all) =>
      all.map((el) => (el as HTMLElement & { value: string }).value),
    );
    expect(texts).toEqual(["-\\infty", "0", "2", "+\\infty"]);
    await expect(
      page.getByRole("button", { name: /zagrada/ }).first(),
    ).toBeDisabled();
  });
});

test.describe("a single value", () => {
  test.beforeEach(async ({ page }) => open(page, "/bank/eks-001"));

  test("reads a pasted comma between digits as decimal", async ({ page }) => {
    await enter(page, fields(page).first(), "");
    await paste(fields(page).first(), "1,5");
    await expect(sent(page)).toHaveValue("1{,}5");
  });

  test("takes log_2 as the index of the logarithm", async ({ page }) => {
    await enter(page, fields(page).first(), "log_2 8");
    await expect(sent(page)).toHaveValue("\\log_28");
  });

  test("sends a command typed as LaTeX at the first click", async ({
    page,
  }) => {
    await enter(page, fields(page).first(), "2\\pi");
    await check(page);
    await expect(page.getByText("Nije tačno", { exact: true })).toBeVisible();
    await expect(sent(page)).toHaveValue("2\\pi");
  });

  test("keeps a locked result when text is pasted into it", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Rezultat" }).click();
    await expect(fields(page).first()).toHaveAttribute("read-only", "");
    await paste(fields(page).first(), "7,5");
    expect(await textOf(fields(page).first())).toBe("2");
  });
});

test("a point has as many boxes as its unknowns and moves on at a comma", async ({
  page,
}) => {
  await open(page, "/bank/vek-002");
  await expect(fields(page)).toHaveCount(8);
  await enter(page, fields(page).nth(2), "0;1;2");
  await expect(sent(page, 2)).toHaveValue("(0;1;2)");
  await expect(fields(page)).toHaveCount(8);
  await enter(page, fields(page).first(), "60");
  await enter(page, fields(page).nth(1), "3/2");
  await check(page);
  await expect(
    page.getByRole("status").filter({ hasText: /tačno|Nije/ }),
  ).toBeVisible();
});

for (const [typed, value] of [
  ["(0;1;2)", "(0;1;2)"],
  ["(0,1,2)", "(0;1;2)"],
  ["(0, 1, 2)", "(0;1;2)"],
  ["(0,1,-1)", "(0;1;-1)"],
  ["(0,1,(1+2)/3)", "(0;1;\\frac{\\left(1+2\\right)}{3})"],
  ["(2+3)/2;1;2", "(\\frac{\\left(2+3\\right)}{2};1;2)"],
  ["((2+3)/2;1;2)", "(\\frac{\\left(2+3\\right)}{2};1;2)"],
] as const)
  test(`a point typed as ${typed} fills its boxes`, async ({ page }) => {
    await open(page, "/bank/vek-002");
    await enter(page, fields(page).nth(2), typed);
    await expect(sent(page, 2)).toHaveValue(value);
  });

test("a task with several parts keeps a field for each", async ({ page }) => {
  await open(page, "/bank/kv-002");
  await expect(fields(page)).toHaveCount(3);
  await enter(page, fields(page).nth(0), "5");
  await enter(page, fields(page).nth(1), "4");
  await enter(page, fields(page).nth(2), "6");
  await check(page);
  await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
});

test("a field offers the keys its topic lists", async ({ page }) => {
  const functions = page.getByRole("button", {
    name: /^(sin|cos|c?tg|arc|ln)/,
  });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await open(page, "/bank/kv-002");
  await enter(page, fields(page).first(), "4");
  await expect(button("√")).toBeVisible();
  await expect(button("π")).toHaveCount(0);
  await expect(functions).toHaveCount(0);

  await open(page, "/bank/kb-003");
  await enter(page, fields(page).first(), "6");
  await expect(button("i")).toBeVisible();

  await open(page, "/bank/trig-001");
  await enter(page, fields(page).first(), "45");
  await button("°").click();
  await page.keyboard.type(";");
  await expect(functions).toHaveText([
    "sin",
    "cos",
    "tg",
    "ctg",
    "arcsin",
    "arccos",
    "arctg",
  ]);
  await button("arctg").click();
  await page.keyboard.type("2");
  await enter(page, fields(page).last(), "");
  await button("arctg").click();
  await page.keyboard.type("2");
  await expect(sent(page)).toHaveValue("45^{\\circ};\\arctg2");
  await expect(sent(page, 1)).toHaveValue("\\arctg2");
  await check(page);
  await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
});

test("an exponent keeps every digit typed into it", async ({ page }) => {
  await open(page, "/bank/eks-001");
  await enter(page, fields(page).first(), "2^10");
  await expect(sent(page)).toHaveValue("2^{10}");
  await open(page, "/bank/log-001");
  await enter(page, fields(page).first(), "2^10");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.type("+1");
  await expect(sent(page)).toHaveValue("2^{10}+1");
});

test("an answer typed in textbook notation is right", async ({ page }) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await open(page, "/bank/komb-002");
  await enter(page, fields(page).first(), "");
  await button("Cₙᵏ").click();
  await page.keyboard.type("25");
  await page.keyboard.press("Tab");
  await page.keyboard.type("2");
  await expect(sent(page)).toHaveValue("C_{25}^2");
  await enter(page, fields(page).nth(1), "");
  await button("Pₙ").click();
  await page.keyboard.type("5");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.type("-12");
  await expect(sent(page, 1)).toHaveValue("P_5-12");
  await enter(page, fields(page).nth(2), "");
  await button("Vₙᵏ").click();
  await page.keyboard.type("13");
  await page.keyboard.press("Tab");
  await page.keyboard.type("2");
  await expect(sent(page, 2)).toHaveValue("V_{13}^2");
  await check(page);
  await expect(page.getByText("Tačno", { exact: true })).toBeVisible();
});

test("a name, a unit, a ratio and a function typed as text are right", async ({
  page,
}) => {
  const right = page.getByText("Tačno", { exact: true });
  await open(page, "/bank/plan-001");
  await enter(page, fields(page).first(), "S=120cm^2");
  await enter(page, fields(page).nth(1), "60:13cm");
  await check(page);
  await expect(right).toBeVisible();
  await open(page, "/bank/trig-001");
  await enter(page, fields(page).first(), "45°;arctg2");
  await enter(page, fields(page).last(), "arctg2");
  await check(page);
  await expect(right).toBeVisible();
});

test("a test restores the boxes of its draft", async ({ page }) => {
  await open(page, "/variants/ftn-p1-2025");
  const rail = page.getByRole("complementary", { name: "Zadaci" });
  await rail.getByRole("button", { name: /Logaritmi/ }).click();
  await enter(page, fields(page).first(), "1/2;3");
  await page.getByRole("button", { name: "Prethodni" }).click();
  await rail.getByRole("button", { name: /Logaritmi/ }).click();
  await expect(fields(page)).toHaveCount(2);
  await expect(sent(page)).toHaveValue("\\frac12;3");
  await page.reload();
  await page.waitForFunction(() => customElements.get("math-field"));
  await expect(fields(page)).toHaveCount(2);
  await expect(sent(page)).toHaveValue("\\frac12;3");
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true, isMobile: true });

  const keys = (page: Page) =>
    page.locator(".ML__keyboard.is-visible .MLK__layer.is-visible");
  const key = (page: Page, value: string) =>
    keys(page).locator(`[data-keycap-value="${value}"]`).first();
  const cap = (page: Page, label: string) =>
    keys(page).getByText(label, { exact: true }).first();

  async function touch(page: Page, path: string) {
    await open(page, path);
    const first = fields(page).first();
    await expect(async () => {
      await first.tap();
      await expect(keys(page)).toBeVisible({ timeout: 500 });
    }).toPass();
  }

  test("a list of values has its own keyboard with a key for the next box", {
    tag: "@mobile",
  }, async ({ page }) => {
    await touch(page, "/bank/log-001");
    await expect(cap(page, "sledeće ⇥")).toBeVisible();
    await key(page, "4").tap();
    await cap(page, "sledeće ⇥").tap();
    await expect(fields(page)).toHaveCount(2);
    await expect(fields(page).nth(1)).toBeFocused();
    await page.waitForTimeout(150);
    await key(page, "2").tap();
    await expect(sent(page)).toHaveValue("4;2");
    for (const count of [2, 1]) {
      await keys(page).locator('[data-command*="deleteBackward"]').tap();
      await expect(fields(page)).toHaveCount(count);
    }
    await expect(keys(page)).toBeVisible();
    await cap(page, "∅").tap();
    await expect(fields(page)).toHaveCount(0);
    await expect(sent(page)).toHaveValue("\\emptyset");
    await expect(keys(page)).toBeHidden();
  });

  test("the key after the decimal comma key goes to the next box", {
    tag: "@mobile",
  }, async ({ page }) => {
    await touch(page, "/bank/log-001");
    await key(page, "1").tap();
    await keys(page).locator('[data-command*="insertDecimalSeparator"]').tap();
    await key(page, "-").tap();
    await expect(fields(page).nth(1)).toBeFocused();
    await page.waitForTimeout(150);
    await key(page, "2").tap();
    await expect(sent(page)).toHaveValue("1;-2");
  });

  test("the infinity after the decimal comma key goes to the next end", {
    tag: "@mobile",
  }, async ({ page }) => {
    await touch(page, "/bank/eks-003");
    await key(page, "0").tap();
    await keys(page).locator('[data-command*="insertDecimalSeparator"]').tap();
    await cap(page, "+∞").tap();
    await expect(fields(page).nth(1)).toBeFocused();
    await expect(sent(page)).toHaveValue("(0;+\\infty)");
  });

  test("the bracket after the decimal comma key closes the last end", {
    tag: "@mobile",
  }, async ({ page }) => {
    await touch(page, "/bank/eks-003");
    await cap(page, "[").tap();
    await key(page, "0").tap();
    await keys(page).locator('[data-command*="moveToNextChar"]').tap();
    await expect(fields(page).nth(1)).toBeFocused();
    await page.waitForTimeout(150);
    await key(page, "2").tap();
    await keys(page).locator('[data-command*="insertDecimalSeparator"]').tap();
    await cap(page, "]").tap();
    await expect(sent(page)).toHaveValue("[0;2]");
    await expect(fields(page).nth(1)).toBeFocused();
  });

  test("an interval has the brackets, the infinity and the union on its keyboard", {
    tag: "@mobile",
  }, async ({ page }) => {
    await touch(page, "/bank/eks-003");
    await cap(page, "[").tap();
    await key(page, "1").tap();
    await keys(page).locator('[data-command*="moveToNextChar"]').tap();
    await expect(fields(page).nth(1)).toBeFocused();
    await page.waitForTimeout(150);
    await key(page, "2").tap();
    await cap(page, ")").tap();
    await expect(sent(page)).toHaveValue("[1;2)");
    await cap(page, "∪").tap();
    await expect(fields(page)).toHaveCount(4);
    await expect(fields(page).nth(2)).toBeFocused();
    await page.waitForTimeout(150);
    await cap(page, "−∞").tap();
    await expect(sent(page)).toHaveValue("[1;2)\\cup(-\\infty;)");
  });

  test("a bracketed pair typed with the decimal comma key lands in two ends", {
    tag: "@mobile",
  }, async ({ page }) => {
    await touch(page, "/bank/eks-003");
    await cap(page, "[").tap();
    await key(page, "0").tap();
    await keys(page).locator('[data-command*="insertDecimalSeparator"]').tap();
    await page.waitForTimeout(150);
    await key(page, "2").tap();
    await cap(page, "]").tap();
    await expect(fields(page)).toHaveCount(2);
    await expect(sent(page)).toHaveValue("[0;2]");
  });

  test("the bracket keys keep the inner parentheses of an end", {
    tag: "@mobile",
  }, async ({ page }) => {
    await touch(page, "/bank/eks-003");
    await cap(page, "[").tap();
    await key(page, "1").tap();
    await keys(page).locator('[data-command*="insertDecimalSeparator"]').tap();
    await cap(page, "(").tap();
    await expect(fields(page).nth(1)).toBeFocused();
    await page.waitForTimeout(150);
    for (const value of ["2", "+", "3"]) await key(page, value).tap();
    await cap(page, ")").tap();
    await cap(page, ")").tap();
    await expect(sent(page)).toHaveValue("[1;\\left(2+3\\right))");
  });

  test("an interval keyboard has a key for no solution", {
    tag: "@mobile",
  }, async ({ page }) => {
    await touch(page, "/bank/eks-003");
    await cap(page, "∅").tap();
    await expect(fields(page)).toHaveCount(0);
    await expect(sent(page)).toHaveValue("\\emptyset");
    await expect(keys(page)).toBeHidden();
  });

  test("the letters keyboard has the operators and keeps the keys of the kind", {
    tag: "@mobile",
  }, async ({ page }) => {
    await touch(page, "/bank/log-001");
    await cap(page, "abc").tap();
    await expect(cap(page, "q")).toBeVisible();
    await expect(cap(page, "sledeće ⇥")).toBeVisible();
    await expect(key(page, "+")).toBeVisible();
    await expect(key(page, "-")).toBeVisible();
    await cap(page, "xⁿ").tap();
    await expect(cap(page, "123")).toBeVisible();
  });

  test("a single value keeps the plain keyboard", { tag: "@mobile" }, async ({
    page,
  }) => {
    await touch(page, "/bank/eks-001");
    await expect(cap(page, "sledeće ⇥")).toBeHidden();
    await expect(cap(page, "abc")).toBeVisible();
    await key(page, "2").tap();
    await cap(page, "abc").tap();
    await expect(cap(page, "q")).toBeVisible();
    await cap(page, "123").tap();
    await expect(sent(page)).toHaveValue("2");
  });

  test("the keys of the topic sit above the digits", {
    tag: "@mobile",
  }, async ({ page }) => {
    await touch(page, "/bank/kv-002");
    await expect(key(page, "4")).toBeVisible();
    await expect(cap(page, "√")).toBeVisible();
    await expect(cap(page, "π")).toBeHidden();
    await expect(cap(page, "arctg")).toBeHidden();
    await touch(page, "/bank/trig-001");
    await expect(cap(page, "π")).toBeVisible();
    await expect(cap(page, "arcsin")).toBeVisible();
    await expect(cap(page, "°")).toBeVisible();
    await cap(page, "arctg").tap();
    await key(page, "2").tap();
    await expect(sent(page)).toHaveValue("\\arctg2");
  });
});
