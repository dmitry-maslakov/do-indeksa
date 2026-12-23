import { handleTunnelRequest } from "@sentry/core";
import { pick } from "es-toolkit";
import { refusal } from "@/server/refusal";

const reportBytes = 1024 * 1024;

export async function POST(request: Request) {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  const status = dsn ? refusal(request.headers, reportBytes) : 404;
  if (!dsn || status) return new Response(null, { status });
  const answer = await handleTunnelRequest({ request, allowedDsns: [dsn] });
  return new Response(answer.body, {
    status: answer.status,
    headers: pick(Object.fromEntries(answer.headers), [
      "retry-after",
      "x-sentry-rate-limits",
    ]),
  });
}
