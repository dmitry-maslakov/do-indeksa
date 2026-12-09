import type { NextRequest } from "next/server";
import { requestExamSchema } from "@/features/catalog/exams";
import { testPage } from "@/features/tests/summaries";
import { pageQuery } from "@/lib/page-query";
import { getProfileId } from "@/server/profile";

const testsQuery = pageQuery.extend({ exam: requestExamSchema });

export async function GET(request: NextRequest) {
  const query = testsQuery.safeParse(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  if (!query.success) return new Response(null, { status: 400 });
  const { exam, offset, locale } = query.data;
  return Response.json(
    await testPage(await getProfileId(), exam, offset, locale),
  );
}
