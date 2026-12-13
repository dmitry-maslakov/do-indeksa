import * as Sentry from "@sentry/nextjs";
import { getSessionCookie } from "better-auth/cookies";
import {
  allMethodSlugs,
  allPrograms,
  allTaskIds,
  allTheoryIds,
  allVariants,
} from "content-collections";
import { memoize } from "es-toolkit";
import { isbot } from "isbot";
import { type NextRequest, NextResponse } from "next/server";
import createMiddleware from "next-intl/middleware";
import { bankHref, pageOf } from "@/features/bank/params";
import { servesExam } from "@/features/catalog/exam-content";
import {
  aboutPaths,
  examByPath,
  examOf,
  examRecord,
  firstOpenExam,
  openExamPath,
} from "@/features/catalog/exams";
import { faculties } from "@/features/catalog/faculties";
import { customTaskIds } from "@/features/variants/variant-id";
import { examCookie, localeCookie, profileCookie } from "@/lib/cookies";
import { pickParam, type RouteTemplate, routeOf } from "@/lib/routes";
import { acceptedLocale } from "./i18n/accepted-locale";
import { routing } from "./i18n/routing";

const intl = createMiddleware(routing);
const idsOf = (items: { id: string }[]) => new Set(items.map((i) => i.id));
const testOf = new Map(allVariants.map((v) => [v.id, v.test]));
const hasVariant = (examId: string, id: string) =>
  examRecord(examId).tests.includes(testOf.get(id) ?? "");
const tasks = new Map(allTaskIds.map((t) => [t.id, t]));
const topicsOf = memoize(
  (examId: string) =>
    new Set(
      allTaskIds.filter((t) => servesExam(examId, t)).map((t) => t.topic),
    ),
);
const hasTopic = (examId: string, topic: string) => topicsOf(examId).has(topic);
const theories = new Map(allTheoryIds.map((t) => [t.id, t]));
const serves = (examId: string, page?: { exams?: string[] }) =>
  page !== undefined && servesExam(examId, page);
const hasTheory = (examId: string, topic: string) =>
  serves(examId, theories.get(topic));
const facultyIds = idsOf(faculties);
const aboutExams = new Set(aboutPaths);
const checkedPrograms = new Set(
  allPrograms.filter((p) => p.checked).map((p) => p.id),
);
const serbianOnly = new Set<RouteTemplate>([
  "/[faculty]",
  "/[faculty]/programs/[slug]",
]);

const examPages: Partial<
  Record<RouteTemplate, (examId: string, ...ids: string[]) => boolean>
> = {
  "/bank/[id]": (examId, id) => serves(examId, tasks.get(id)),
  "/bank/topic/[topic]": hasTopic,
  "/bank/topic/[topic]/[page]": (examId, topic, page) =>
    hasTopic(examId, topic) && pageOf(page) !== undefined,
  "/theory/[topic]": hasTheory,
  "/theory/[topic]/methods": hasTheory,
  "/theory/[topic]/methods/[method]": (examId, topic, slug) =>
    hasTheory(examId, topic) &&
    serves(
      examId,
      allMethodSlugs.find((m) => m.topic === topic && m.slug === slug),
    ),
  "/variants/[id]": (examId, id) =>
    hasVariant(examId, id) ||
    customTaskIds(id, examOf(examId).positions.length, (taskId) =>
      tasks.has(taskId),
    ) !== undefined,
  "/variants/[id]/solutions": hasVariant,
};

const contentPages: Partial<
  Record<RouteTemplate, (...ids: string[]) => boolean>
> = {
  "/[faculty]": (faculty) => facultyIds.has(faculty),
  "/[faculty]/programs/[slug]": (faculty, slug) =>
    checkedPrograms.has(`${faculty}/${slug}`),
};

function withTraceTiming(response: NextResponse) {
  const timing = Object.entries(Sentry.getTraceData())
    .map(([name, value]) => `${name};desc="${value}"`)
    .join(", ");
  if (timing) response.headers.append("Server-Timing", timing);
  return response;
}

const notFound = (request: NextRequest, locale: string) =>
  NextResponse.rewrite(new URL(`/${locale}/404`, request.url));

const firstExamPath = () => examOf(firstOpenExam()).path;

function returningTo(request: NextRequest) {
  const chosen = openExamPath(request.cookies.get(examCookie)?.value ?? "");
  if (chosen) return chosen;
  if (request.cookies.has(profileCookie) || getSessionCookie(request))
    return firstExamPath();
}

function toSerbian(request: NextRequest, locale: string) {
  const url = request.nextUrl.clone();
  url.pathname = url.pathname.slice(locale.length + 1);
  return NextResponse.redirect(url, 308);
}

function visitorLocale(request: NextRequest) {
  const chosen = request.cookies.get(localeCookie)?.value;
  const remembered = routing.locales.find((l) => l === chosen);
  if (remembered) return remembered;
  if (isbot(request.headers.get("user-agent"))) return routing.defaultLocale;
  return acceptedLocale(request.headers.get("accept-language"));
}

function personal(url: URL) {
  const response = NextResponse.redirect(url, 307);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function toExam(request: NextRequest, locale: string, path: string) {
  const url = request.nextUrl.clone();
  const prefix = locale === routing.defaultLocale ? "" : `/${locale}`;
  url.pathname = `${prefix}${path}`;
  return personal(url);
}

function toLocale(request: NextRequest, locale: string) {
  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${url.pathname === "/" ? "" : url.pathname}`;
  return personal(url);
}

async function respond(request: NextRequest) {
  const {
    locale: written,
    prefixed,
    exam,
    route,
    params,
  } = routeOf(request.nextUrl.pathname);
  const locale =
    prefixed || serbianOnly.has(route) ? written : visitorLocale(request);
  const target =
    route === "/" &&
    !exam &&
    !request.nextUrl.searchParams.has(pickParam) &&
    returningTo(request);
  if (target) return toExam(request, locale, target);
  if (locale !== written) return toLocale(request, locale);
  const examId = exam ? examByPath(exam) : undefined;
  if (exam && !examId) return notFound(request, locale);
  if (route === "/about" && !(exam && aboutExams.has(exam)))
    return notFound(request, locale);
  const topic = request.nextUrl.searchParams.get("topic");
  if (route === "/bank" && topic !== null) {
    if (topic && !(examId && hasTopic(examId, topic)))
      return notFound(request, locale);
    const url = request.nextUrl.clone();
    url.pathname = url.pathname.replace(/\/bank$/, bankHref({ topic }));
    url.searchParams.delete("topic");
    return NextResponse.redirect(url, 308);
  }
  if (
    contentPages[route]?.(...params) === false ||
    (examId && examPages[route]?.(examId, ...params) === false)
  )
    return notFound(request, locale);
  if (serbianOnly.has(route) && locale !== routing.defaultLocale)
    return toSerbian(request, locale);
  return intl(request);
}

export default async function proxy(request: NextRequest) {
  return withTraceTiming(await respond(request));
}

export const config = {
  matcher: "/((?!api|_next|.*/opengraph-image[^/]*$|.*\\.[a-zA-Z0-9]+$).*)",
};
