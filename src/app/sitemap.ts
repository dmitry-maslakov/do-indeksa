import { chunk } from "es-toolkit";
import type { MetadataRoute } from "next";
import { checkedPrograms } from "@/features/admission/programs";
import { bankHref } from "@/features/bank/params";
import type { ExamContent } from "@/features/catalog/exam-content";
import {
  aboutPaths,
  canonicalExam,
  canonicalHref,
  examOf,
  inExam,
  openExamIds,
} from "@/features/catalog/exams";
import { faculties } from "@/features/catalog/faculties";
import { tasks } from "@/features/catalog/tasks";
import { topics } from "@/features/catalog/topics";
import { theories, theoryMethods } from "@/features/theory/theory";
import { variantsOf } from "@/features/variants/variants";
import { languages } from "@/i18n/alternates";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { siteUrl } from "@/lib/site";

const urlsPerSitemap = 10_000;

const inSearch = (content: ExamContent) => Boolean(canonicalExam(content));

const examPages = (examId: string) => [
  "/",
  "/bank",
  ...topics
    .filter((t) => examOf(examId).topics.includes(t.id))
    .map((t) => bankHref({ topic: t.id })),
  "/variants",
  ...variantsOf(examId).listed.map((v) => `/variants/${v.id}`),
  "/theory",
];

const translatedPages = [
  "/",
  "/privacy",
  "/terms",
  ...openExamIds.flatMap((id) => examPages(id).map((href) => inExam(id, href))),
];

const untranslatedPages = [
  ...faculties.map((f) => `/${f.id}`),
  ...aboutPaths.map((path) => `${path}/about`),
  ...checkedPrograms.map((p) => `/${p.faculty}/programs/${p.slug}`),
  ...theories
    .filter(inSearch)
    .flatMap((theory) =>
      [`/theory/${theory.topic}`, `/theory/${theory.topic}/methods`].map(
        (href) => canonicalHref(theory, href),
      ),
    ),
  ...theoryMethods
    .filter(inSearch)
    .map((m) => canonicalHref(m, `/theory/${m.topic}/methods/${m.slug}`)),
  ...openExamIds.flatMap((id) =>
    variantsOf(id).listed.map((v) => inExam(id, `/variants/${v.id}/solutions`)),
  ),
];

const url = (path: string) => new URL(path, siteUrl).href;

const withLanguages = (href: string) =>
  routing.locales.map((locale) => ({
    url: url(getPathname({ href, locale })),
    alternates: {
      languages: Object.fromEntries(
        Object.entries(languages(href)).map(([l, path]) => [l, url(path)]),
      ),
    },
  }));

const inDefaultLocale = (href: string) => ({
  url: url(getPathname({ href, locale: routing.defaultLocale })),
});

const sitemaps = (): MetadataRoute.Sitemap[] => [
  [
    ...translatedPages.flatMap(withLanguages),
    ...untranslatedPages.map(inDefaultLocale),
  ],
  ...chunk(
    tasks
      .filter(inSearch)
      .map((t) => inDefaultLocale(canonicalHref(t, `/bank/${t.id}`))),
    urlsPerSitemap,
  ),
];

export async function generateSitemaps() {
  return sitemaps().map((_, id) => ({ id }));
}

export default async function sitemap({
  id,
}: {
  id: Promise<string>;
}): Promise<MetadataRoute.Sitemap> {
  return sitemaps()[Number(await id)] ?? [];
}
