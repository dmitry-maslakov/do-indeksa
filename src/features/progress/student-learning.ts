import "server-only";
import { cache } from "react";
import { examOf } from "@/features/catalog/exams";
import { getActivity, getTaskLogs } from "./attempt-log";
import { learningAsOf } from "./learning/build-learning";
import type { Learning } from "./learning/state";

export const getTimeline = cache(async (profileId: string, examId: string) => {
  const [logs, activity] = await Promise.all([
    getTaskLogs(profileId),
    getActivity(profileId),
  ]);
  const now = Date.now();
  return { now, learningAt: learningAsOf(examId, { logs, activity }, now) };
});

export async function getLearning(
  profileId: string,
  examId: string,
): Promise<Learning> {
  const { now, learningAt } = await getTimeline(profileId, examId);
  const learning = learningAt(now);
  const { topics } = examOf(examId);
  return {
    ...learning,
    topics: new Map(
      [...learning.topics].filter(([topic]) => topics.includes(topic)),
    ),
  };
}
