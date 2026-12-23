import type { NextRequest } from "next/server";
import { z } from "zod";
import { loadEarlier, loadEarlierRows } from "@/features/bank/queue/queue";
import { requestExamSchema } from "@/features/catalog/exams";
import { topicIdSchema } from "@/features/catalog/topics";
import { getProfileId } from "@/server/profile";

const earlierQuery = z.object({
  exam: requestExamSchema,
  topic: topicIdSchema,
  group: z.string().optional(),
});

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const query = earlierQuery.safeParse(Object.fromEntries(searchParams));
  if (!query.success) return new Response(null, { status: 400 });
  const { exam, topic, group } = query.data;
  const profileId = await getProfileId();
  return Response.json(
    group
      ? await loadEarlierRows(profileId, exam, topic, group)
      : await loadEarlier(profileId, exam, topic),
  );
}
