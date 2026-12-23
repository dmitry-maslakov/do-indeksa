import { expect, type Locator, type Page, test } from "@playwright/test";
import { at } from "./fixtures";

const langOf = (part: Locator) =>
  part.evaluate((node) => node.closest<HTMLElement>("[lang]")?.lang);

test("healthz answers without a redirect", async ({ request }) => {
  const res = await request.get("/api/healthz", { maxRedirects: 0 });
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ ok: true });
});

test("serves pages with nothing personal whole from the cache", async ({
  request,
}) => {
  for (const path of [
    "/terms",
    "/privacy",
    "/ftn",
    "/about",
    "/ru/about",
    "/theory",
    "/ru/theory/exponential-equations",
    "/theory/exponential-equations/methods",
    "/en/theory/exponential-equations/methods/substitution",
    "/ru/variants/ftn-p1-2025/solutions",
  ]) {
    const response = await request.get(at(path));
    expect(response.status(), path).toBe(200);
    const headers = response.headers();
    expect(headers["x-nextjs-postponed"], path).toBeUndefined();
    expect(headers["cache-control"], path).toContain("s-maxage");
  }
});

for (const [path, status] of [
  [at("/"), 200],
  ["/api/healthz", 200],
  [at("/nope"), 404],
] as const)
  test(`${path} carries the standard response headers`, async ({ request }) => {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status()).toBe(status);
    const headers = response.headers();
    expect(headers).toMatchObject({
      "content-security-policy": "frame-ancestors 'none'",
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
    });
    expect(headers).not.toHaveProperty("x-powered-by");
  });

test("sends no messages that only the server reads", async ({ request }) => {
  for (const path of ["/terms", "/ru/terms", "/en/terms"])
    expect(await (await request.get(path)).text(), path).not.toContain(
      "ExamAbout",
    );
});

test("preloads only the math fonts a page draws", async ({ request }) => {
  const formulas = ["KaTeX_Main-Regular", "KaTeX_Math-Italic"];
  for (const [path, fonts] of [
    ["/ftn", []],
    ["/theory/exponential-equations", formulas],
    ["/bank/eks-003", ["KaTeX_Main-Italic", ...formulas]],
  ] as const) {
    const { link = "" } = (await request.get(at(path))).headers();
    const preloaded = link.match(/KaTeX_[\w-]+/g) ?? [];
    expect([...new Set(preloaded)].sort(), path).toEqual(fonts);
  }
});

test("sends the html of a formula once", async ({ request }) => {
  for (const path of [
    "/theory/exponential-equations",
    "/variants/ftn-p1-2025/solutions",
  ]) {
    const html = await (await request.get(at(path))).text();
    expect(html, path).toContain('class="katex-html"');
    expect(html, path).not.toContain('\\"katex-html');
  }
});

test("serves robots and sitemap", async ({ request }) => {
  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  const rules = await robots.text();
  expect(rules).toContain("Sitemap: https://doindeksa.rs/sitemap/0.xml");
  expect(rules).toContain("Disallow: /*/review");
  const parts = [...rules.matchAll(/^Sitemap: (.+)$/gm)].map(
    ([, href]) => new URL(href as string).pathname,
  );
  expect(parts.length).toBeGreaterThan(1);
  const sitemaps: string[] = [];
  for (const part of parts) {
    const sitemap = await request.get(part);
    expect(sitemap.status()).toBe(200);
    const xml = await sitemap.text();
    expect(xml.match(/<loc>/g)?.length).toBeLessThanOrEqual(50_000);
    sitemaps.push(xml);
  }
  const [pages = "", ...tasks] = sitemaps;
  expect(pages).toContain("<loc>https://doindeksa.rs/ftn</loc>");
  expect(pages).not.toContain("<loc>https://doindeksa.rs/ru/ftn</loc>");
  expect(pages).toContain("<loc>https://doindeksa.rs/ftn/p1/about</loc>");
  expect(pages).not.toContain("/ru/ftn/p1/about</loc>");
  expect(pages).toContain("<loc>https://doindeksa.rs/ftn/p1/bank</loc>");
  expect(pages).toContain("<loc>https://doindeksa.rs/ru/ftn/p1/bank</loc>");
  expect(pages).toContain(
    "<loc>https://doindeksa.rs/ftn/p1/theory/exponential-equations</loc>",
  );
  expect(pages).not.toContain("/ru/ftn/p1/theory/exponential-equations");
  expect(pages).toContain(
    "<loc>https://doindeksa.rs/ftn/p1/variants/ftn-p1-2025/solutions</loc>",
  );
  expect(pages).not.toContain(
    "<loc>https://doindeksa.rs/ftn/p1/variants/ftn-p1-2025</loc>",
  );
  expect(pages).not.toContain("/ru/variants/ftn-p1-2025/solutions");
  expect(pages).not.toContain("/bank/eks-001");
  const urls = tasks.join();
  expect(urls).toContain("https://doindeksa.rs/ftn/p1/bank/eks-001");
  expect(urls).not.toContain("/ru/ftn/p1/bank/eks-001");
  expect(urls).not.toContain("<loc>https://doindeksa.rs/ftn/p1/bank</loc>");
  expect(sitemaps.join()).not.toContain("/launch");
});

const screens = [
  [
    "/",
    "Predlog za danas",
    "Priprema za prijemni iz matematike na FTN-u u Novom Sadu (P1)",
  ],
  [
    "/bank",
    "Banka zadataka",
    "Zadaci za prijemni P1 iz matematike na FTN-u · Do indeksa",
  ],
  [
    "/bank/eks-001",
    "Proveri",
    "Eksponencijalne jednačine i nejednačine, zadatak 1: Rešiti jednačinu 4^x - 3·2^x - 4 = 0 · Do indeksa",
  ],
  [
    "/variants",
    "Probni testovi",
    "FTN P1 prijemni iz matematike: zadaci sa rešenjima i probni testovi · Do indeksa",
  ],
  [
    "/variants/ftn-p1-2025/solutions",
    "Reši kao test",
    "FTN P1 prijemni 2025: zadaci sa rešenjima · Do indeksa",
  ],
  ["/review", "Analiza", "Analiza · Do indeksa"],
  ["/stats", "Statistika", "Statistika · Do indeksa"],
  ["/privacy", "Šta čuvamo", "Politika privatnosti · Do indeksa"],
  ["/terms", "Do indeksa ne garantuje upis", "Uslovi korišćenja · Do indeksa"],
] as const;

for (const [path, text, title] of screens) {
  test(`renders ${path}`, async ({ page }) => {
    const res = await page.goto(at(path));
    expect(res?.status()).toBe(200);
    await expect(page.getByText(text).first()).toBeVisible();
    await expect(page).toHaveTitle(title);
  });
}

test("names each bank page in its main heading", async ({ page }) => {
  const heading = page.getByRole("heading", { level: 1 });
  await page.goto(at("/bank/topic/exponential-equations"));
  await expect(heading).toHaveText("Eksponencijalne jednačine i nejednačine");
  await page.goto(at("/bank/eks-001"));
  await expect(heading).toHaveText(
    "Eksponencijalne jednačine i nejednačine, zadatak 1: Rešiti jednačinu 4^x - 3·2^x - 4 = 0",
  );
});

test.describe("names pages in the words people search for", () => {
  const description = (page: Page) => page.locator('meta[name="description"]');

  test("a programme by its abbreviation", async ({ page }) => {
    await page.goto("/ftn/programs/siit");
    const name = /^Softversko inženjerstvo i informacione tehnologije \(SIIT\)/;
    await expect(page).toHaveTitle(new RegExp(`${name.source}, FTN: `));
    await expect(description(page)).toHaveAttribute(
      "content",
      new RegExp(`${name.source} na FTN-u u `),
    );
  });

  test("the test of a past exam by its faculty and code", async ({ page }) => {
    await page.goto(at("/variants/ftn-p1-2025"));
    await expect(page).toHaveTitle(
      "FTN P1 prijemni 2025: probni test · Do indeksa",
    );
    await expect(description(page)).toHaveAttribute(
      "content",
      /^Prijemni iz matematike na FTN-u 2025\. godine kao probni test: 10 zadataka, \d+ min, sa merenjem vremena\. Rešenja su na posebnoj strani\.$/,
    );
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "noindex",
    );
  });

  test("a task as an entrance exam task", async ({ page }) => {
    await page.goto(at("/bank/eks-001"));
    await expect(description(page)).toHaveAttribute(
      "content",
      /^Eksponencijalne jednačine i nejednačine, zadatak 1 za prijemni iz matematike\. /,
    );
  });

  test("an exam task by its exam alone", async ({ page }) => {
    const res = await page.goto(at("/bank/ftn-2025-03"));
    test.skip(res?.status() === 404, "no exam task in this content");
    await expect(description(page)).toHaveAttribute(
      "content",
      /^FTN prijemni 2025, zadatak 3\. (?!.*za prijemni iz matematike)/,
    );
  });

  test("a bank topic with its solutions", async ({ page }) => {
    await page.goto(at("/bank/topic/exponential-equations"));
    await expect(page).toHaveTitle(
      "Eksponencijalne jednačine i nejednačine: zadaci sa rešenjima za prijemni P1 na FTN-u · Do indeksa",
    );
  });

  test("the exam home in its only main heading", async ({ page }) => {
    await page.goto(at("/"));
    const title =
      "Priprema za prijemni iz matematike na FTN-u u Novom Sadu (P1)";
    await expect(page).toHaveTitle(title);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText([title]);
  });
});

const missing = [
  "/bank/unknown",
  "/review/a/b",
  "/theory/nema-teme",
  "/theory/nema-teme/methods",
  "/theory/exponential-equations/methods/nema-metode",
  "/variants/nema-varijante",
  "/variants/set-nema-zadatka",
  "/variants/nema-varijante/solutions",
  "/bank/topic/nope",
  "/bank/topic/logarithms/1",
  "/bank/topic/logarithms/999",
  "/exams/ftn-p3",
  "/no-such-faculty",
  "/ftn/programs/nema-smera",
  "/ftn/p1/bank/%5Bid%5D",
  "/ftn/p1/bank/%E0%A4%A",
];

for (const path of missing) {
  test(`titles the not found page at ${path}`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status()).toBe(404);
    await expect(page).toHaveTitle("Stranica nije pronađena · Do indeksa");
    await expect(page.getByRole("banner")).toBeVisible();
  });
}

test("marks Serbian content on the pages of another language", async ({
  page,
}) => {
  await page.goto(at("/ru/bank/eks-001"));
  const check = page.getByRole("button", { name: "Проверить" });
  expect(await langOf(check)).toBe("ru");
  const statement = page.getByText("Rešiti jednačinu");
  expect(await langOf(statement.last())).toBe("sr-Latn");
  await page.goto(at("/ru/theory/exponential-equations"));
  const theory = page.locator(".theory");
  expect(await langOf(theory.locator("p").first())).toBe("sr-Latn");
  const label = theory.getByText(/^(Запомни|Пример)$/).first();
  expect(await langOf(label)).toBe("ru");
  const section = page.getByRole("complementary").locator('a[href*="#"]');
  expect(await langOf(section.first())).toBe("sr-Latn");
});

test("keeps other locales of Serbian content out of search", async ({
  request,
}) => {
  const noindex = '<meta name="robots" content="noindex"/>';
  for (const path of [
    "/ru/bank/eks-001",
    "/en/about",
    "/en/theory/exponential-equations",
    "/ru/theory/exponential-equations/methods",
    "/en/variants/ftn-p1-2025/solutions",
  ]) {
    expect(await (await request.get(at(path))).text(), path).toContain(noindex);
  }
  for (const path of [
    "/bank/eks-001",
    "/about",
    "/theory/exponential-equations",
    "/variants/ftn-p1-2025/solutions",
    "/ru/bank",
  ]) {
    expect(await (await request.get(at(path))).text(), path).not.toContain(
      noindex,
    );
  }
});

test("keeps missing pages out of search before scripts run", async ({
  request,
}) => {
  for (const path of [
    ...missing,
    "/ru/theory/nema-teme",
    "/en/variants/nema-varijante",
    "/ru/exams/ftn-p7",
    "/ru/no-such-faculty",
  ]) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(404);
    expect(await res.text(), path).toContain(
      '<meta name="robots" content="noindex"/>',
    );
  }
});

test("shares an exam's pages with the image of its faculty", async ({
  page,
  request,
}) => {
  for (const [path, folder] of [
    ["/", "/sr-Latn"],
    [at("/bank/eks-001"), "/sr-Latn/ftn"],
    [at("/ru/theory"), "/ru/ftn"],
  ] as const) {
    await page.goto(path);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
      "content",
      "summary_large_image",
    );
    const image = new URL(
      (await page
        .locator('meta[property="og:image"]')
        .getAttribute("content")) ?? "",
    ).pathname;
    expect(image, path).toMatch(new RegExp(`^${folder}/opengraph-image`));
    const res = await request.get(image);
    expect(res.headers()["content-type"], path).toBe("image/png");
  }
});

test("switches the locale", async ({ page }) => {
  await page.goto(at("/bank"));
  await page.getByRole("button", { name: /jezik/i }).click();
  await page.getByRole("menuitemradio", { name: "Русский" }).click();
  await expect(page).toHaveURL(new RegExp(`/ru${at("/bank")}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Банк задач",
  );
});
