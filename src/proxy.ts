import * as Sentry from "@sentry/nextjs";
import { attempt } from "es-toolkit";
import { type NextRequest, NextResponse } from "next/server";
import createMiddleware from "next-intl/middleware";
import { examByPath, openExamPath } from "@/features/catalog/exams";
import { examCookie } from "@/lib/cookies";
import {
  forwardedActionHeader,
  pickParam,
  type RouteTemplate,
  routeOf,
} from "@/lib/routes";
import { routing } from "./i18n/routing";

const intl = createMiddleware(routing);
const serbianOnly = new Set<RouteTemplate>([
  "/[faculty]",
  "/[faculty]/programs/[slug]",
]);

function isMalformed(pathname: string) {
  const [, path] = attempt(() => decodeURIComponent(pathname));
  return path === null || /[[\]%]/.test(path);
}

function withTraceTiming(response: NextResponse) {
  const timing = Object.entries(Sentry.getTraceData())
    .map(([name, value]) => `${name};desc="${value}"`)
    .join(", ");
  if (timing) response.headers.append("Server-Timing", timing);
  return response;
}

const notFound = (request: NextRequest, locale: string) =>
  NextResponse.rewrite(new URL(`/${locale}/404`, request.url));

function toSerbian(request: NextRequest, locale: string) {
  const url = request.nextUrl.clone();
  url.pathname = url.pathname.slice(locale.length + 1);
  return NextResponse.redirect(url, 308);
}

function toExam(request: NextRequest, locale: string, path: string) {
  const url = request.nextUrl.clone();
  const prefix = locale === routing.defaultLocale ? "" : `/${locale}`;
  url.pathname = `${prefix}${path}`;
  const response = NextResponse.redirect(url, 307);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

async function respond(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const { locale, exam, route } = routeOf(pathname);
  if (isMalformed(pathname) || (exam && !examByPath(exam)))
    return notFound(request, locale);
  const target =
    route === "/" &&
    !exam &&
    !searchParams.has(pickParam) &&
    openExamPath(request.cookies.get(examCookie)?.value ?? "");
  if (target) return toExam(request, locale, target);
  if (serbianOnly.has(route) && locale !== routing.defaultLocale)
    return toSerbian(request, locale);
  return intl(request);
}

const isForwardedAction = (request: NextRequest) =>
  request.method === "POST" && request.headers.has(forwardedActionHeader);

export default async function proxy(request: NextRequest) {
  if (isForwardedAction(request)) return NextResponse.next();
  return withTraceTiming(await respond(request));
}

export const config = {
  matcher: "/((?!api|_next|.*/opengraph-image[^/]*$|.*\\.[a-zA-Z0-9]+$).*)",
};
