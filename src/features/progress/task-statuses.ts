import "server-only";
import { and, desc, eq, gte, inArray, ne } from "drizzle-orm";
import { cache } from "react";
import { noId, shownParts } from "@/db/columns";
import { attempts, reveals, taskSessions } from "@/db/schema";
import { epochMs } from "@/db/sql";
import { db } from "@/server/db";
import { getShownTasks, getSkippedTasks } from "./attempt-log";
import type {
  Answered,
  Outcome,
  TaskStatuses,
  Touch,
  TouchStatus,
} from "./status";
import { decisiveAttempts } from "./task-stats";

const latestAttemptsOf = (profileId: string, taskIds?: string[], since = 0) =>
  db
    .selectDistinctOn([attempts.taskId], {
      taskId: attempts.taskId,
      correct: attempts.correct,
      createdAt: attempts.createdAt,
    })
    .from(attempts)
    .where(
      and(
        decisiveAttempts(profileId, taskIds),
        gte(attempts.createdAt, new Date(since)),
      ),
    )
    .orderBy(attempts.taskId, desc(attempts.createdAt));

const allLatestAttempts = cache(async (profileId: string) =>
  latestAttemptsOf(profileId),
);

async function getLatestAttempts(
  profileId: string,
  taskIds?: string[],
  since?: number,
) {
  if (profileId === noId) return [];
  return taskIds
    ? latestAttemptsOf(profileId, taskIds, since)
    : allLatestAttempts(profileId);
}

export async function getTaskStatuses(
  profileId: string,
  taskIds?: string[],
  since?: number,
): Promise<TaskStatuses> {
  const rows = await getLatestAttempts(profileId, taskIds, since);
  return new Map<string, Answered>(
    rows.map((row) => [row.taskId, row.correct ? "solved" : "wrong"]),
  );
}

export const getTouches = cache(async (profileId: string): Promise<Touch[]> => {
  if (profileId === noId) return [];
  return db
    .select({
      taskId: taskSessions.taskId,
      kind: taskSessions.kind,
      from: epochMs(taskSessions.startedAt),
      to: epochMs(taskSessions.lastSeenAt),
    })
    .from(taskSessions)
    .where(eq(taskSessions.profileId, profileId))
    .orderBy(taskSessions.startedAt);
});

export async function getVisitStatuses(
  profileId: string,
  taskIds: string[],
  since: number,
) {
  if (profileId === noId || !taskIds.length)
    return new Map<string, TouchStatus>();
  const [decided, shown, skipped] = await Promise.all([
    getTaskStatuses(profileId, taskIds, since),
    getShownTasks(profileId, since),
    getSkippedTasks(profileId, taskIds, since),
  ]);
  const statusOf = (taskId: string): TouchStatus => {
    const answered = decided.get(taskId);
    if (answered) return answered;
    if (shown.has(taskId)) return "revealed";
    return skipped.has(taskId) ? "skipped" : "opened";
  };
  return new Map(taskIds.map((id) => [id, statusOf(id)]));
}

const inPractice = ne(taskSessions.kind, "mock");

export async function getOutcomes(
  profileId: string,
  taskIds: string[],
): Promise<Outcome[]> {
  if (profileId === noId || !taskIds.length) return [];
  const [answered, shown] = await Promise.all([
    db
      .select({
        taskId: attempts.taskId,
        at: epochMs(attempts.createdAt),
        correct: attempts.correct,
      })
      .from(attempts)
      .innerJoin(taskSessions, eq(taskSessions.id, attempts.sessionId))
      .where(and(decisiveAttempts(profileId, taskIds), inPractice)),
    db
      .select({
        taskId: reveals.taskId,
        at: epochMs(reveals.createdAt),
      })
      .from(reveals)
      .innerJoin(taskSessions, eq(taskSessions.id, reveals.sessionId))
      .where(
        and(
          eq(reveals.profileId, profileId),
          inArray(reveals.taskId, taskIds),
          inArray(reveals.part, shownParts),
          inPractice,
        ),
      ),
  ]);
  return [
    ...answered.map(({ correct, ...row }) => ({
      ...row,
      result: correct ? ("solved" as const) : ("wrong" as const),
    })),
    ...shown.map((row) => ({ ...row, result: "revealed" as const })),
  ].sort((a, b) => a.at - b.at);
}

export async function getSolved(profileId: string) {
  const rows = await getLatestAttempts(profileId);
  return rows.filter((row) => row.correct);
}
