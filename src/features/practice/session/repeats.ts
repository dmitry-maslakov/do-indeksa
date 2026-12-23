import "server-only";
import { eq, sql } from "drizzle-orm";
import type { reveals, skips } from "@/db/schema";
import type { Tx } from "@/server/db";

export async function findRepeat(
  tx: Tx,
  table: typeof reveals | typeof skips,
  profileId: string,
  id: string | undefined,
) {
  if (!id) return {};
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${id}, 0))`,
  );
  const [stored] = await tx
    .select({ profileId: table.profileId, sessionId: table.sessionId })
    .from(table)
    .where(eq(table.id, id));
  if (!stored) return { newId: id };
  return stored.profileId === profileId
    ? { repeat: { id, sessionId: stored.sessionId } }
    : {};
}
