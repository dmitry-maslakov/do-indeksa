import type { Locator, Page } from "@playwright/test";
import { allExams, allFaculties } from "content-collections";
import { sortBy } from "es-toolkit";
import { createTranslator } from "next-intl";
import en from "../messages/en.json";
import ru from "../messages/ru.json";
import sr from "../messages/sr-Latn.json";
import { examCookie } from "../src/lib/cookies";
import { at, cookieOf, expect, hydrated, test } from "./fixtures";

const [exam] = sortBy(
  allExams.filter((e) => e.open),
  ["order"],
);
const faculty = allFaculties.find((f) => f.id === exam?.faculty);
if (!exam || !faculty) throw new Error("no open exam");
const pill = `${faculty.short} · ${exam.title}`;

const openList = async (page: Page, phone: boolean, name: string) => {
  await page.getByRole("banner").getByRole("button", { name: pill }).click();
  return page.getByRole(phone ? "dialog" : "menu", { name });
};

test(
  "the exam switcher opens the chosen exam and remembers it",
  { tag: "@responsive" },
  async ({ page, errors }, { project }) => {
    const phone = project.name === "mobile";
    await page.goto(at("/bank"));
    await expect.poll(() => cookieOf(page.context(), examCookie)).toBe(exam.id);
    await page.evaluate(
      (name) => cookieStore.set({ name, value: "stale", path: "/" }),
      examCookie,
    );
    expect(await cookieOf(page.context(), examCookie)).toBe("stale");

    const list = await openList(page, phone, "Ispit");
    await expect(list).toBeVisible();
    await expect(
      list.getByText(`${faculty.short} · ${faculty.city}`),
    ).toBeVisible();
    await expect(
      list
        .getByRole("link", { name: "Svi ispiti" })
        .or(list.getByRole("menuitem", { name: "Svi ispiti" })),
    ).toHaveAttribute("href", "/?pick=1");

    const current = list
      .getByRole(phone ? "link" : "menuitemradio", { name: exam.name })
      .and(page.locator(`[href="${exam.path}"]`));
    await expect(current).toHaveAttribute(
      phone ? "aria-current" : "aria-checked",
      "true",
    );
    await current.click();

    await expect(page).toHaveURL(new RegExp(`${exam.path}$`));
    await expect(list).toBeHidden();
    expect(await cookieOf(page.context(), examCookie)).toBe(exam.id);
    expect(errors).toEqual([]);
  },
);

test(
  "the exam switcher marks the planned exams as coming soon",
  { tag: "@responsive" },
  async ({ page }, { project }) => {
    const phone = project.name === "mobile";
    await page.goto(at("/bank"));
    const list = await openList(page, phone, "Ispit");
    const row = list
      .getByRole(phone ? "listitem" : "menuitem")
      .filter({ hasText: sr.ExamSwitcher.planned });
    const titles = allExams
      .filter((e) => e.planned && e.faculty === faculty.id)
      .map((e) => e.title);
    for (const title of titles) {
      const planned = row.filter({ hasText: title });
      await expect(planned).toBeVisible();
      if (!phone) await expect(planned).toBeDisabled();
    }
    await expect(row.getByRole("link")).toHaveCount(0);
  },
);

function menuLinks(
  locale: "sr-Latn" | "en",
  messages: Pick<typeof en, "ExamSwitcher">,
) {
  const t = createTranslator({ locale, messages, namespace: "ExamSwitcher" });
  return {
    about: t("about", { exam: exam?.title ?? "", subject: "" }),
    programs: t("faculty", { faculty: faculty?.short ?? "" }),
    all: t("all"),
  };
}

test(
  "the exam menu leads to the exam page and the faculty page",
  { tag: "@responsive" },
  async ({ page, errors }, { project }) => {
    const phone = project.name === "mobile";
    const { about, programs, all } = menuLinks("sr-Latn", sr);
    const rowOf = (list: Locator, name: string) =>
      list.getByRole(phone ? "link" : "menuitem", { name });

    await page.goto(at("/bank"));
    let list = await openList(page, phone, "Ispit");
    await expect(
      list.getByRole(phone ? "link" : "menuitem").filter({ hasText: "→" }),
    ).toHaveText([about, programs, all].map((name) => `${name}→`));
    await expect(rowOf(list, about)).toHaveAttribute(
      "href",
      `${exam.path}/about`,
    );
    await expect(rowOf(list, programs)).toHaveAttribute(
      "href",
      `/${faculty.id}`,
    );
    await rowOf(list, about).click();
    await expect(page).toHaveURL(new RegExp(`${exam.path}/about$`));
    await expect(list).toBeHidden();

    list = await openList(page, phone, "Ispit");
    await rowOf(list, programs).click();
    await expect(page).toHaveURL(new RegExp(`/${faculty.id}$`));
    await expect(list).toBeHidden();
    expect(errors).toEqual([]);
  },
);

test(
  "the switcher keeps its labels in other languages",
  { tag: "@responsive" },
  async ({ page }, { project }) => {
    await page.goto(at("/en"));
    const list = await openList(page, project.name === "mobile", "Exam");
    await expect(list.locator(`a[href="/en${exam.path}"]`)).toContainText(
      exam.label?.en ?? exam.name,
    );
    await expect(
      list
        .getByRole("link", { name: "All exams" })
        .or(list.getByRole("menuitem", { name: "All exams" })),
    ).toHaveAttribute("href", "/en?pick=1");
    const { about, programs } = menuLinks("en", en);
    await expect(
      list
        .getByRole("link", { name: about })
        .or(list.getByRole("menuitem", { name: about })),
    ).toHaveAttribute("href", `/en${exam.path}/about`);
    await expect(
      list
        .getByRole("link", { name: programs })
        .or(list.getByRole("menuitem", { name: programs })),
    ).toHaveAttribute("href", `/${faculty.id}`);
  },
);

test(
  "the header menus close when the student goes back",
  { tag: "@responsive" },
  async ({ page }, { project }) => {
    const phone = project.name === "mobile";
    const nav = page.getByRole("navigation", { name: "Glavna navigacija" });
    const language = async () => {
      await page.getByRole("button", { name: "Jezik" }).click();
      return page.getByRole("menu");
    };
    await page.goto(at("/bank"));
    await hydrated(page);
    for (const open of [() => openList(page, phone, "Ispit"), language]) {
      await nav.getByRole("link", { name: "Teorija" }).click();
      await expect(page).toHaveURL(/\/theory$/);
      const list = await open();
      await expect(list).toBeVisible();
      await page.goBack();
      await expect(page).toHaveURL(/\/bank$/);
      await expect(list).toBeHidden();
    }
  },
);

const catalogs = [
  ["", sr],
  ["/ru", ru],
  ["/en", en],
] as const;

for (const signedIn of [false, true])
  test(`the header fits narrow phones ${signedIn ? "signed in" : "as a guest"}`, {
    tag: "@mobile",
  }, async ({ page, auth }) => {
    if (signedIn) await auth.signIn();
    for (const [locale, { UserMenu }] of catalogs) {
      await page.goto(at(`${locale}/bank`));
      const header = page.getByRole("banner");
      const switcher = header.getByRole("button", { name: pill });
      const account = signedIn
        ? header.getByRole("button", { name: UserMenu.account })
        : header.getByRole("button", { name: UserMenu.signIn });
      await expect(account).toBeVisible();
      if (!signedIn) await expect(account).toHaveText(UserMenu.signIn);

      for (const width of [320, 360, 375, 390, 430]) {
        await page.setViewportSize({ width, height: 844 });
        const where = `${locale || "/sr-Latn"} ${width}px`;
        await expect(switcher, where).toHaveText(
          width < 400 ? exam.title : pill,
          { useInnerText: true },
        );
        const fit = await header.evaluate((root) => {
          const page = document.documentElement;
          const boxes = [...root.querySelectorAll("a, button")]
            .filter((el) => el.checkVisibility())
            .map((el) => ({
              rect: el.getBoundingClientRect(),
              clipped:
                el.scrollWidth > el.clientWidth ||
                el.scrollHeight > el.clientHeight,
            }));
          const sorted = boxes
            .map(({ rect }) => rect)
            .sort((a, b) => a.left - b.left);
          return {
            overflow: page.scrollWidth - page.clientWidth,
            left: Math.round(sorted[0]?.left ?? 0),
            right: Math.round(page.clientWidth - (sorted.at(-1)?.right ?? 0)),
            clipped: boxes.some((b) => b.clipped),
            overlap: sorted.some(
              (r, i) => i > 0 && r.left < (sorted[i - 1]?.right ?? 0),
            ),
          };
        });
        expect(fit, where).toEqual({
          overflow: 0,
          left: 16,
          right: 16,
          clipped: false,
          overlap: false,
        });
      }
    }
  });
