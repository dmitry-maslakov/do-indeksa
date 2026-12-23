import * as Sentry from "@sentry/nextjs";
import { isbot } from "isbot";
import { dropSpanQueries, sentryOptions } from "@/lib/sentry";

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { env } = await import("./server/env");
  await import("./features/catalog/task-store");
  Sentry.init({
    ...sentryOptions,
    dsn: env.SENTRY_DSN,
    beforeSendSpan: dropSpanQueries,
    integrations: [
      Sentry.httpIntegration({
        disableIncomingRequestSpans: true,
        sessions: false,
      }),
      Sentry.nodeRuntimeMetricsIntegration({ collect: { memExternal: true } }),
    ],
    tracesSampler: ({ normalizedRequest: request, inheritOrSampleWith }) =>
      request?.method === "HEAD" ||
      isbot(request?.headers?.["user-agent"]) ||
      /\/api\/(healthz|events|monitoring)$/.test(request?.url ?? "")
        ? 0
        : inheritOrSampleWith(1),
  });
}

export const onRequestError = Sentry.captureRequestError;
