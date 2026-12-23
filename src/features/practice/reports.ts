import "server-only";
import { reports } from "@/db/schema";
import { db } from "@/server/db";

type Report = Pick<
  typeof reports.$inferInsert,
  "id" | "taskId" | "kind" | "message"
>;

export async function saveReport(profileId: string, report: Report) {
  const [stored] = await db
    .insert(reports)
    .values({ ...report, profileId })
    .onConflictDoNothing()
    .returning({ id: reports.id });
  return stored !== undefined;
}
