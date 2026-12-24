import "server-only";
import {
  and,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { noId } from "@/db/columns";
import { attempts, taskSessions } from "@/db/schema";
import { epochMs } from "@/db/sql";
import { getTask } from "@/features/catalog/tasks";
import { dayMs } from "@/lib/dates";
import { db } from "@/server/db";
import type { TaskOutcome } from "./topic-mistakes";
import type { TaskStat } from "./weak-topics";

const accuracyDays = 30;

const decidesStatus = or(
  eq(attempts.correct, true),
  sql`'wrong' = any(${attempts.outcomes})`,
);

export const decisiveAttempts = (profileId: string, taskIds?: string[]) =>
  and(
    eq(attempts.profileId, profileId),
    taskIds && inArray(attempts.taskId, taskIds),
    decidesStatus,
    eq(attempts.afterShown, false),
  );

export const sessionMs = sql`extract(epoch from ${taskSessions.lastSeenAt} - ${taskSessions.startedAt}) * 1000`;

const countWhere = (condition: SQL) =>
  sql<number>`count(*) filter (where ${condition})`.mapWith(Number);

export async function getTaskStats(profileId: string): Promise<TaskStat[]> {
  const recent = gte(
    attempts.createdAt,
    new Date(Date.now() - accuracyDays * dayMs),
  );
  const rows = await db
    .select({
      taskId: attempts.taskId,
      attempts: count(),
      right: countWhere(eq(attempts.correct, true)),
    })
    .from(attempts)
    .where(and(decisiveAttempts(profileId), recent))
    .groupBy(attempts.taskId);
  return rows.flatMap((row) => {
    const task = getTask(row.taskId);
    return task ? { ...row, topic: task.topic } : [];
  });
}

export async function getPracticeSpans(profileId: string) {
  return db
    .select({
      at: epochMs(taskSessions.startedAt),
      tz: taskSessions.tz,
      ms: sql<number>`${sessionMs}`.mapWith(Number),
    })
    .from(taskSessions)
    .where(eq(taskSessions.profileId, profileId));
}

export async function getTaskOutcomes(
  profileId: string,
  since: Date,
): Promise<TaskOutcome[]> {
  const [rows, times] = await Promise.all([
    db
      .select({
        taskId: attempts.taskId,
        wrong: sql<boolean>`bool_or(not ${attempts.correct})`,
      })
      .from(attempts)
      .where(and(decisiveAttempts(profileId), gte(attempts.createdAt, since)))
      .groupBy(attempts.taskId),
    db
      .select({
        taskId: taskSessions.taskId,
        ms: sql<number>`sum(${sessionMs})`.mapWith(Number),
      })
      .from(taskSessions)
      .where(
        and(
          eq(taskSessions.profileId, profileId),
          gte(taskSessions.startedAt, since),
        ),
      )
      .groupBy(taskSessions.taskId),
  ]);
  const ms = new Map(times.map((t) => [t.taskId, t.ms]));
  return rows.flatMap((row) => {
    const task = getTask(row.taskId);
    return task
      ? { ...row, topic: task.topic, ms: ms.get(row.taskId) ?? 0 }
      : [];
  });
}

export async function getZone(profileId: string) {
  if (profileId === noId) return null;
  const [row] = await db
    .select({ tz: taskSessions.tz })
    .from(taskSessions)
    .where(
      and(eq(taskSessions.profileId, profileId), isNotNull(taskSessions.tz)),
    )
    .orderBy(desc(taskSessions.startedAt))
    .limit(1);
  return row?.tz ?? null;
}
