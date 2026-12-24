import { type NextRequest, NextResponse } from "next/server";
import { clientEvents as accountEvents } from "@/features/account/account-events";
import { clientEvents as bankEvents } from "@/features/bank/bank-events";
import { clientEvents as practiceEvents } from "@/features/practice/practice-events";
import { clientEvents as testEvents } from "@/features/tests/test-events";
import { clientEvents as theoryEvents } from "@/features/theory/theory-events";
import { clientEvents as variantEvents } from "@/features/variants/variant-events";
import { batchParser } from "@/lib/analytics-schema";
import { batchBytes } from "@/lib/analytics-transport";
import { clientEvents } from "@/lib/site-events";
import { keepAid, trackBatch, visitorOf } from "@/server/analytics";
import { findProfileId } from "@/server/profile";
import { refusal } from "@/server/refusal";

const parseBatch = batchParser([
  ...clientEvents,
  ...accountEvents,
  ...practiceEvents,
  ...testEvents,
  ...bankEvents,
  ...theoryEvents,
  ...variantEvents,
]);

export async function POST(request: NextRequest) {
  const { headers } = request;
  const status = headers.get("content-type")?.startsWith("application/json")
    ? refusal(headers, batchBytes)
    : 415;
  if (status) return new Response(null, { status });
  const batch = parseBatch(await request.text());
  if (!batch) return new Response(null, { status: 400 });
  const visitor = visitorOf(headers, request.cookies);
  trackBatch(visitor, batch, findProfileId);
  const response = new NextResponse(null, { status: 204 });
  keepAid(response, visitor);
  return response;
}
