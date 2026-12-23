import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { reveals } from "@/db/schema";
import { getTask } from "@/features/catalog/tasks";
import { findRepeat } from "@/features/practice/session/repeats";
import {
  liveSession,
  testTaskSession,
} from "@/features/practice/session/task-sessions";
import { db } from "@/server/db";

export const revealPartSchema = z.union([
  z.enum(["answer", "solution"]),
  z.number().int().min(0).max(2),
]);

export type RevealPart = z.infer<typeof revealPartSchema>;

export const revealOwner = z.union([
  z.object({ testSessionId: z.uuid() }),
  z.object({ sessionId: z.uuid().optional() }),
]);

interface Opening {
  id?: string;
  taskId: string;
  part: RevealPart;
  owner: z.infer<typeof revealOwner>;
}

const hintParts = ["hint1", "hint2", "hint3"] as const;

function storedPart(taskId: string, part: RevealPart) {
  const task = getTask(taskId);
  if (!task) return;
  if (typeof part !== "number") return part;
  return part < task.hints.length ? hintParts[part] : undefined;
}

export async function recordReveal(
  profileId: string,
  { id, taskId, part, owner }: Opening,
) {
  const stored = storedPart(taskId, part);
  if (!stored) return;
  return db.transaction(async (tx) => {
    const { newId, repeat } = await findRepeat(tx, reveals, profileId, id);
    const session =
      "testSessionId" in owner
        ? {
            id: await testTaskSession(
              tx,
              profileId,
              taskId,
              owner.testSessionId,
            ),
            kind: "mock" as const,
            created: false,
          }
        : await liveSession(
            tx,
            profileId,
            taskId,
            owner.sessionId ?? repeat?.sessionId,
          );
    if (repeat) {
      await tx
        .update(reveals)
        .set({ sessionId: session.id })
        .where(eq(reveals.id, repeat.id));
      return { session };
    }
    const [reveal] = await tx
      .insert(reveals)
      .values({
        id: newId,
        profileId,
        taskId,
        part: stored,
        sessionId: session.id,
      })
      .returning({ part: reveals.part, createdAt: reveals.createdAt });
    return { session, reveal };
  });
}
