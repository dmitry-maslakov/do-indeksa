import type { Metadata } from "next";
import { createTranslator, type Locale } from "next-intl";
import { expect, it, vi } from "vitest";
import { routing } from "@/i18n/routing";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import sr from "../../messages/sr-Latn.json";
import { generateMetadata as topicList } from "./[locale]/(app)/[faculty]/[exam]/(site)/bank/topic/[topic]/page";
import { generateMetadata as solutions } from "./[locale]/(app)/[faculty]/[exam]/(site)/variants/[id]/solutions/page";

const catalogs = { "sr-Latn": sr, ru, en };

const request = vi.hoisted(() => ({ locale: "sr-Latn" as Locale }));

vi.mock("next-intl/server", () => ({
  getLocale: async () => request.locale,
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

const exams = [
  { faculty: "ftn", exam: "p1", id: "ftn-p1-mix-1" },
  { faculty: "etf", exam: "math", id: "etf-math-mix-1" },
];

async function titlesOf({ id, ...exam }: (typeof exams)[number]) {
  const at = <T extends object>(params: T) => ({
    params: Promise.resolve({ locale: request.locale, ...exam, ...params }),
    searchParams: Promise.resolve({}),
  });
  const pages: Metadata[] = [
    await topicList(at({ topic: "logarithms" })),
    await solutions(at({ id })),
  ];
  return pages.map(({ title }) => title);
}

it.each(routing.locales)(
  "topic lists and solutions of two exams have different titles in %s",
  async (locale) => {
    request.locale = locale;
    const titles = (await Promise.all(exams.map(titlesOf))).flat();
    expect(titles.every(Boolean)).toBe(true);
    expect(titles).toEqual([...new Set(titles)]);
  },
);
