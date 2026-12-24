import "server-only";
import { cache } from "react";
import { getTaskLogs } from "./attempt-log";
import { learningAsOf } from "./learning/build-learning";
import type { Learning } from "./learning/state";
import { isStuck, suggest } from "./suggestion";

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

export async function getStuck(profileId: string, examId: string) {
  return isStuck((await getLearning(profileId, examId)).knowledge, Date.now());
}

export async function getTopicPlan(profileId: string, examId: string) {
  const learning = await getLearning(profileId, examId);
  const topics = [...learning.topics].map(([topic, { status }]) => ({
    topic,
    ...status,
  }));
  return { topics, suggestion: suggest(learning, Date.now()) };
}
