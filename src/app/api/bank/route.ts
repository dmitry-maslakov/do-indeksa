import type { NextRequest } from "next/server";
import { bankPage } from "@/features/bank/feed";
import { loadBankFilters } from "@/features/bank/params";
import { findTasks } from "@/features/bank/search";
import { examPathSchema, firstOpenExam } from "@/features/catalog/exams";
import { getTaskStatuses } from "@/features/progress/progress";
import { pageQuery } from "@/lib/page-query";
import { getProfileId } from "@/server/profile";

const bankQuery = pageQuery.extend({
  exam: examPathSchema.default(firstOpenExam()),
});

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const query = bankQuery.safeParse(Object.fromEntries(searchParams));
  if (!query.success) return new Response(null, { status: 400 });
  const filters = loadBankFilters(searchParams);
  const statuses = filters.status
    ? await getTaskStatuses(await getProfileId())
    : undefined;
  const tasks = findTasks(query.data.exam, filters, statuses);
  return Response.json(
    await bankPage(tasks, query.data.offset, query.data.locale),
  );
}
