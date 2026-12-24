import "server-only";
import { getLocale } from "next-intl/server";
import { nextTasks, startOf } from "@/features/bank/queue/queue";
import { getTopicPlan } from "@/features/progress/student-learning";
import { summarizeWeekly } from "@/features/tests/summaries";
import type { WeeklyVariant } from "@/features/variants/weekly";
import { getProfileId } from "@/server/profile";

export async function loadHome(examId: string, weekly?: WeeklyVariant) {
  const profileId = await getProfileId();
  const [{ topics, suggestion }, starts, weeklyTest] = await Promise.all([
    getTopicPlan(profileId, examId),
    nextTasks(profileId, examId),
    weekly && summarizeWeekly(profileId, examId, weekly, await getLocale()),
  ]);
  const start = suggestion && startOf(starts, suggestion.topic, "home_hero");
  return {
    weeklyTest,
    hero: start && {
      ...suggestion,
      ...start,
      recommendation: start.recommendation && {
        ...start.recommendation,
        headline: suggestion.reason,
      },
    },
    rows: Object.fromEntries(
      topics.map(({ topic, fill, state }) => [
        topic,
        { fill, state, ...startOf(starts, topic, "topic_row") },
      ]),
    ),
  };
}

export type HomeData = Awaited<ReturnType<typeof loadHome>>;
