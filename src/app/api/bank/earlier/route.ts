import type { NextRequest } from "next/server";
import { loadBankFilters } from "@/features/bank/params";
import { loadEarlier } from "@/features/bank/queue/queue";
import { firstOpenExam } from "@/features/catalog/exams";
import { topicIdSchema } from "@/features/catalog/topics";
import { getProfileId } from "@/server/profile";

export async function GET(request: NextRequest) {
  const { topic } = loadBankFilters(request.nextUrl.searchParams);
  const known = topicIdSchema.safeParse(topic);
  if (!known.success) return new Response(null, { status: 400 });
  return Response.json(
    await loadEarlier(await getProfileId(), firstOpenExam(), known.data),
  );
}
