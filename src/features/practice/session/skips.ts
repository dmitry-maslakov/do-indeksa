import "server-only";
import { eq } from "drizzle-orm";
import { skips } from "@/db/schema";
import { db } from "@/server/db";
import { findRepeat } from "./repeats";
import { liveSession } from "./task-sessions";

interface Skip {
  id?: string;
  taskId: string;
  sessionId?: string;
}

export const recordSkip = (
  profileId: string,
  { id, taskId, sessionId }: Skip,
) =>
  db.transaction(async (tx) => {
    const { newId, repeat } = await findRepeat(tx, skips, profileId, id);
    const session = await liveSession(
      tx,
      profileId,
      taskId,
      sessionId ?? repeat?.sessionId,
    );
    if (repeat) {
      await tx
        .update(skips)
        .set({ sessionId: session.id })
        .where(eq(skips.id, repeat.id));
      return { session };
    }
    const [skip] = await tx
      .insert(skips)
      .values({ id: newId, profileId, taskId, sessionId: session.id })
      .returning({ createdAt: skips.createdAt });
    return { session, skip };
  });
