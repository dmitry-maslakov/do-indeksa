import { range } from "es-toolkit";
import type { Metadata } from "next";
import { createFormatter, createTranslator, type Locale } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { subjectWords } from "@/features/catalog/exam-words";
import { routing } from "@/i18n/routing";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import sr from "../../messages/sr-Latn.json";
import { generateMetadata as landing } from "./[locale]/(app)/(landing)/page";
import { generateMetadata as theoryTopic } from "./[locale]/(app)/[faculty]/[exam]/(read)/theory/[topic]/page";
import { generateMetadata as about } from "./[locale]/(app)/[faculty]/[exam]/(site)/about/page";
import { generateMetadata as bank } from "./[locale]/(app)/[faculty]/[exam]/(site)/bank/page";
import { generateMetadata as topicPage } from "./[locale]/(app)/[faculty]/[exam]/(site)/bank/topic/[topic]/[page]/page";
import { generateMetadata as topicList } from "./[locale]/(app)/[faculty]/[exam]/(site)/bank/topic/[topic]/page";
import { generateMetadata as home } from "./[locale]/(app)/[faculty]/[exam]/(site)/page";
import { generateMetadata as theory } from "./[locale]/(app)/[faculty]/[exam]/(site)/theory/page";
import { generateMetadata as solutions } from "./[locale]/(app)/[faculty]/[exam]/(site)/variants/[id]/solutions/page";
import { generateMetadata as variants } from "./[locale]/(app)/[faculty]/[exam]/(site)/variants/page";
import { generateMetadata as testPage } from "./[locale]/(app)/[faculty]/[exam]/(test)/variants/[id]/page";
import { generateMetadata as examLayout } from "./[locale]/(app)/[faculty]/[exam]/layout";

const catalogs = { "sr-Latn": sr, ru, en };

const request = vi.hoisted(() => ({ locale: "sr-Latn" as Locale }));

const rounds = vi.hoisted(() => [
  { id: "etf-math-2025-2", sitting: 2 },
  { id: "etf-math-2025-3", sitting: 3 },
  { id: "etf-math-2025-mock-1", mock: 1 },
  { id: "etf-math-2025-mock-2", mock: 2 },
]);

vi.mock("next-intl/server", () => ({
  getLocale: async () => request.locale,
  getFormatter: async () => createFormatter({ locale: request.locale }),
  getTranslations: async (scope: "Metadata" | { namespace: "Metadata" }) =>
    createTranslator({
      locale: request.locale,
      messages: catalogs[request.locale],
      namespace: typeof scope === "string" ? scope : scope.namespace,
    }),
}));

vi.mock("@/server/env", () => ({ env: {} }));

vi.mock("@/server/db", () => ({ db: {} }));

vi.mock("@/server/profile", () => ({ getProfileId: vi.fn() }));

vi.mock("content-collections", async (importOriginal) => {
  const content = await importOriginal<typeof import("content-collections")>();
  const find = <T extends { id: string }>(items: T[], id: string) => {
    const item = items.find((x) => x.id === id);
    if (!item) throw new Error(`${id} is missing`);
    return item;
  };
  const math = find(content.allExams, "etf-math");
  const task = find(content.allTasks, "log-001");
  const choiceTest = find(content.allTests, "etf-math");
  const paper = find(content.allVariants, "ftn-p1-2025");
  const mix = find(content.allVariants, "etf-math-mix-1");
  return {
    ...content,
    allExams: [
      ...content.allExams,
      {
        ...find(content.allExams, "ftn-p1"),
        id: "ftn-p2",
        segment: "p2",
        path: "/ftn/p2",
        title: "P2",
        test: "p2-math",
        order: 2,
      },
      {
        ...math,
        id: "etf-physics",
        segment: "physics",
        path: "/etf/physics",
        title: "Fizika",
        name: "Fizika",
        label: { ru: "Физика", en: "Physics" },
        test: "etf-physics",
        order: 11,
      },
    ],
    allTasks: [
      ...content.allTasks,
      ...range(100).map((i) => ({ ...task, id: `more-${i}` })),
    ],
    allTests: [
      ...content.allTests,
      { ...find(content.allTests, "ftn-math"), id: "p2-math" },
      { ...choiceTest, id: "etf-physics", subject: "physics" },
    ],
    allVariants: [
      ...content.allVariants,
      { ...paper, id: "ftn-p2-2025", test: "p2-math" },
      {
        ...paper,
        title: "Mix",
        kind: "curated",
        id: "ftn-p2-mix-1",
        test: "p2-math",
      },
      ...["etf-math", "etf-physics"].map((test) => ({
        ...mix,
        kind: "official",
        year: 2025,
        id: `${test}-2025`,
        test,
      })),
      ...rounds.map((round) => ({
        ...mix,
        ...round,
        kind: "official",
        year: 2025,
        test: "etf-math",
      })),
      { ...mix, id: "etf-physics-mix-1", test: "etf-physics" },
    ],
  };
});

const exams = ["ftn-p1", "ftn-p2", "etf-math", "etf-physics"];

const topic = "logarithms";

const roundPages = (locale: Locale) =>
  Promise.all(
    ["etf-math-2025", ...rounds.map(({ id }) => id)].flatMap(
      (id): Promise<Metadata>[] => {
        const props = {
          params: Promise.resolve({ locale, faculty: "etf", exam: "math", id }),
          searchParams: Promise.resolve({}),
        };
        return [testPage(props), solutions(props)];
      },
    ),
  );

async function pagesOf(id: string) {
  const [faculty = "", exam = ""] = id.split("-");
  const at = <T extends object>(params: T) => ({
    params: Promise.resolve({
      locale: request.locale,
      faculty,
      exam,
      ...params,
    }),
    searchParams: Promise.resolve({}),
  });
  const pages: Record<string, Metadata> = {
    home: await home(at({})),
    bank: await bank(at({})),
    topic: await topicList(at({ topic })),
    "second page of a topic": await topicPage(at({ topic, page: "2" })),
    variants: await variants(at({})),
    "past paper": await testPage(at({ id: `${id}-2025` })),
    "solutions of a past paper": await solutions(at({ id: `${id}-2025` })),
    "solutions of our test": await solutions(at({ id: `${id}-mix-1` })),
    theory: await theory(at({})),
    about: await about(at({})),
  };
  const shared: Record<string, Metadata> = {
    layout: await examLayout({ ...at({}), children: null }),
    "theory topic": await theoryTopic(at({ topic: "exponential-equations" })),
  };
  return { pages, shared };
}

const titleOf = ({ title }: Metadata) =>
  title && typeof title === "object" && "absolute" in title
    ? title.absolute
    : title;

describe.each(routing.locales)("the pages of an exam in %s", (locale) => {
  it("have titles that no other exam has", async () => {
    request.locale = locale;
    const titles = (
      await Promise.all(exams.map(async (id) => (await pagesOf(id)).pages))
    ).flatMap((pages) => Object.values(pages).map(titleOf));
    expect(titles.every(Boolean)).toBe(true);
    expect(titles).toEqual([...new Set(titles)]);
  });

  it("tell the papers of one year apart", async () => {
    request.locale = locale;
    const pages = await roundPages(locale);
    for (const texts of [pages.map(titleOf), pages.map((p) => p.description)])
      expect(new Set(texts).size).toBe(pages.length);
  });

  it("name the subject of the exam", async () => {
    request.locale = locale;
    const { pages, shared } = await pagesOf("etf-physics");
    for (const [name, page] of Object.entries({ ...pages, ...shared })) {
      const text = `${titleOf(page) ?? ""} ${page.description}`;
      expect(text, name).toMatch(/fizik|физик|physics/i);
      expect(text, name).not.toMatch(/matemat|математ|math/i);
    }
  });

  it("are introduced by the subjects of all open exams", async () => {
    request.locale = locale;
    const page = await landing();
    for (const text of [titleOf(page), page.description])
      expect(text).toMatch(
        /matematike i fizike|математике и физике|maths and physics/,
      );
  });
});

it("a closed exam without a test is called by its name", async () => {
  expect(await subjectWords(["ftn-p3"], "sr-Latn")).toBe("ispit 3");
});
