import "server-only";
import { cache } from "react";
import { getTaskLogs } from "./attempt-log";
import { learningAsOf } from "./learning/build-learning";
import type { Learning } from "./learning/state";

export const getTimeline = cache(async (profileId: string, examId: string) => {
  const logs = await getTaskLogs(profileId);
  const now = Date.now();
  return { now, learningAt: learningAsOf(examId, logs, now) };
});

export async function getLearning(
  profileId: string,
  examId: string,
): Promise<Learning> {
  const { now, learningAt } = await getTimeline(profileId, examId);
  return learningAt(now);
}
