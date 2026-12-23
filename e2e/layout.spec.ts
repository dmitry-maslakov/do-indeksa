import type { Page } from "@playwright/test";
import en from "../messages/en.json";
import ru from "../messages/ru.json";
import sr from "../messages/sr-Latn.json";
import { at, expect, overflow, scrollToEnd, test } from "./fixtures";

test(
  "the main navigation follows the breakpoint",
  { tag: "@responsive" },
  async ({ page }, { project }) => {
    await page.goto(at("/"));
    const nav = page.getByRole("navigation", { name: "Glavna navigacija" });
    await expect(nav).toHaveCount(1);
    await expect(page.getByRole("banner").getByRole("navigation")).toHaveCount(
      project.name === "mobile" ? 0 : 1,
    );
    await expect(nav.getByRole("link", { name: "Početna" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    for (const [name, path] of [
      ["Zadaci", /\/bank$/],
      ["Testovi", /\/variants$/],
      ["Teorija", /\/theory$/],
    ] as const) {
      const link = nav.getByRole("link", { name });
      await link.click();
      await expect(page).toHaveURL(path);
      await expect(link).toHaveAttribute("aria-current", "page");
    }

    await page.goto(at("/review"));
    await expect(nav.getByRole("link", { name: "Testovi" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  },
);

for (const path of ["/variants/ftn-p1-2025/solutions", "/bank/eks-001"])
  test(`${path} scrolls its formulas only sideways`, async ({ page }) => {
    await page.goto(at(path));
    const texts = page.locator("main div.math-text");
    await expect(texts.first()).toBeVisible();
    const scrolls = await texts.evaluateAll((all) =>
      all.map((text) => getComputedStyle(text).overflowY),
    );
    expect(new Set(scrolls)).toEqual(new Set(["hidden"]));
  });

for (const path of [
  "/variants/ftn-p1-2025/solutions",
  "/theory/exponential-equations",
  "/bank/eks-001",
])
  test(`${path} prints without the navigation`, async ({ page }) => {
    await page.emulateMedia({ media: "print" });
    await page.goto(at(path));
    for (const width of [718, 1047]) {
      await page.setViewportSize({ width, height: 1000 });
      await expect(page.getByRole("main")).toBeVisible();
      for (const role of [
        "banner",
        "contentinfo",
        "navigation",
        "complementary",
      ] as const)
        await expect(page.getByRole(role), `${role} ${width}px`).toHaveCount(0);
      await expect(
        page.locator("[data-phone-bar]").filter({ visible: true }),
      ).toHaveCount(0);
    }
  });

const signedInRoutes = [
  "/",
  "/bank",
  "/bank/eks-001",
  "/variants",
  "/variants/set-eks-001",
  "/variants/ftn-p1-2025/solutions",
  "/review",
  "/stats",
  "/privacy",
];

const guestOnlyRoutes = [
  "/terms",
  "/ftn",
  "/about",
  "/theory",
  "/theory/exponential-equations",
  "/theory/exponential-equations/methods",
  "/theory/exponential-equations/methods/substitution",
];

async function fitsPhone(
  page: Page,
  errors: string[],
  path: string,
  account: string,
) {
  await page.goto(at(path));
  await expect(
    /^\/(bank|theory|variants)\//.test(path)
      ? page.getByRole("main")
      : page.getByRole("banner").getByRole("button", { name: account }),
  ).toBeVisible();
  await page.waitForFunction(
    () => !document.querySelector("math-field:not(:defined)"),
  );

  for (const width of [390, 375, 360, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
      `${width}px`,
    ).toBe(0);
  }
  expect(errors).toEqual([]);
}

for (const path of [...signedInRoutes, ...guestOnlyRoutes])
  test(`${path} fits a guest phone`, { tag: "@mobile" }, ({ page, errors }) =>
    fitsPhone(page, errors, path, "Prijavi se"),
  );

for (const path of signedInRoutes)
  test(`${path} fits a signed-in phone`, { tag: "@mobile" }, async ({
    page,
    auth,
    errors,
  }) => {
    await auth.signIn();
    await fitsPhone(page, errors, path, "Nalog");
  });

for (const [path, { UserMenu }] of [
  ["/ru", ru],
  ["/en", en],
] as const)
  test(`${path} fits a guest phone`, { tag: "@mobile" }, ({ page, errors }) =>
    fitsPhone(page, errors, path, UserMenu.signIn),
  );

async function openInLargeText(page: Page, path: string) {
  const session = await page.context().newCDPSession(page);
  await session.send("Page.enable");
  await session.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(path);
  await expect(page.locator("html")).toHaveCSS("font-size", "32px");
}

for (const [locale, { Bank, UserMenu, LocaleSwitcher }] of [
  ["", sr],
  ["/ru", ru],
  ["/en", en],
] as const)
  test(`${locale || "/sr-Latn"} bank fits a phone with large text`, {
    tag: "@mobile",
  }, async ({ page }) => {
    await openInLargeText(page, at(`${locale}/bank`));
    const header = page.getByRole("banner");
    for (const control of [
      header.getByRole("link", { name: "do indeksa" }),
      header.getByRole("button", { name: "FTN · P1" }),
      header.getByRole("button", { name: LocaleSwitcher.label }),
      header.getByRole("button", { name: UserMenu.signIn }),
      page
        .getByRole("navigation", { name: Bank.title })
        .getByRole("link", { name: Bank.all }),
    ])
      await expect(control).toBeInViewport({ ratio: 1 });
    expect(await overflow(page)).toBe(0);
  });

test("the test bar fits a phone with large text", { tag: "@mobile" }, async ({
  page,
}) => {
  await openInLargeText(page, at("/variants/ftn-p1-2025"));
  const main = page.getByRole("main");
  for (const control of [
    main.getByRole("link", { name: "Nazad" }).filter({ visible: true }),
    main.getByRole("timer").filter({ visible: true }),
    main.getByRole("button", { name: "Završi", exact: true }),
  ])
    await expect(control).toBeInViewport({ ratio: 1 });
  expect(await overflow(page)).toBe(0);
});

test("the answer bar and the interval field fit a phone with large text", {
  tag: "@mobile",
}, async ({ page }) => {
  await openInLargeText(page, at("/bank/eks-003"));
  const bar = page.locator("[data-phone-bar]").filter({ visible: true });
  for (const action of [
    bar.getByRole("button", { name: "Proveri" }),
    bar.getByRole("link", { name: "Preskoči" }),
  ])
    await expect(action).toBeInViewport({ ratio: 1 });

  const field = page.locator("[data-field=interval]").filter({ visible: true });
  await expect(field.getByRole("button")).toHaveCount(3);
  expect(
    await field.evaluate((frame) => frame.scrollWidth - frame.clientWidth),
  ).toBe(0);

  await scrollToEnd(page);
  const last = await page.getByText("Prijavi grešku u zadatku").boundingBox();
  const over = await bar.boundingBox();
  if (!last || !over) throw new Error("an element has no box");
  expect(last.y + last.height).toBeLessThanOrEqual(over.y);
});

test("the nav comes back after leaving a task on a phone", {
  tag: "@mobile",
}, async ({ page }) => {
  const nav = page.getByRole("navigation", { name: "Glavna navigacija" });
  await page.goto(at("/bank"));
  await page.getByRole("link", { name: "Preporučeno" }).first().click();
  await expect(page).toHaveURL(/\/bank\/(?!start\/)[\w-]+$/);
  await expect(nav).toBeHidden();
  await expect(page.getByRole("banner")).toBeHidden();
  await page.goBack();
  await expect(page).toHaveURL(/\/bank$/);
  await expect(nav).toBeVisible();
  await expect(page.getByRole("banner")).toBeVisible();
});

test("a theory topic keeps only the bottom bar on a phone", {
  tag: "@mobile",
}, async ({ page }) => {
  await page.goto(at("/theory/exponential-equations"));
  await expect(
    page.getByRole("main").getByRole("link", { name: "Teorija" }).first(),
  ).toBeVisible();
  await expect(page.getByRole("banner")).toBeHidden();
  await expect(
    page.getByRole("navigation", { name: "Glavna navigacija" }),
  ).toBeVisible();
});

test.describe("before scripts run", () => {
  test.use({ javaScriptEnabled: false });

  test("a phone gets each page's chrome from the server", {
    tag: "@mobile",
  }, async ({ page }) => {
    const nav = page.getByRole("navigation", { name: "Glavna navigacija" });
    for (const [path, header, bottom] of [
      ["/bank", true, true],
      ["/bank/eks-001", false, false],
      ["/theory/exponential-equations", false, true],
      ["/variants/ftn-p1-2025", false, false],
    ] as const) {
      await page.goto(at(path));
      await expect(page.getByRole("banner"), path).toBeVisible({
        visible: header,
      });
      await expect(nav, path).toBeVisible({ visible: bottom });
    }
  });
});
