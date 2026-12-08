import type { NextRequest } from "next/server";
import { z } from "zod";
import { loadEarlier } from "@/features/bank/queue/queue";
import { examPathSchema, firstOpenExam } from "@/features/catalog/exams";
import { topicIdSchema } from "@/features/catalog/topics";
import { getProfileId } from "@/server/profile";

const earlierQuery = z.object({
  exam: examPathSchema.default(firstOpenExam()),
  topic: topicIdSchema,
});

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const query = earlierQuery.safeParse(Object.fromEntries(searchParams));
  if (!query.success) return new Response(null, { status: 400 });
  const { exam, topic } = query.data;
  return Response.json(await loadEarlier(await getProfileId(), exam, topic));
}
