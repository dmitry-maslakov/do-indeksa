import type * as SentryModule from "@sentry/nextjs";
import { analyticsConsent } from "./analytics-browser";
import { sentryOptions } from "./sentry";

const early: unknown[] = [];
let sentry: typeof SentryModule | undefined;

export function keepEarlyError(error: unknown) {
  if (!sentry && error) early.push(error);
}

export function reportError(error: Error & { digest?: string }) {
  if (error.digest) return;
  if (sentry) sentry.captureException(error);
  else early.push(error);
}

export function routerTransitionStart(href: string, type: string) {
  sentry?.captureRouterTransitionStart(href, type);
}

export async function startSentry() {
  const [loaded, { isbot }] = await Promise.all([
    import("@sentry/nextjs"),
    import("isbot"),
  ]);
  const bot = isbot(navigator.userAgent);
  loaded.init({
    ...sentryOptions,
    dataCollection: {
      ...sentryOptions.dataCollection,
      httpHeaders: { request: { allow: ["user-agent"] }, response: false },
    },
    tracesSampler: () => (!bot && analyticsConsent() === "on" ? 1 : 0),
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    tunnel: "/api/monitoring",
    integrations: [
      loaded.browserTracingIntegration({
        shouldCreateSpanForRequest: (url) => !url.endsWith("/api/events"),
      }),
    ],
  });
  sentry = loaded;
  for (const error of early.splice(0)) loaded.captureException(error);
}
