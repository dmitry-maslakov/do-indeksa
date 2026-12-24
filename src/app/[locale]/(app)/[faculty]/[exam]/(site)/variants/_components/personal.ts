import "server-only";
import { getLocale } from "next-intl/server";
import { examOf } from "@/features/catalog/exams";
import { getTaskStats } from "@/features/progress/task-stats";
import { weakTopics } from "@/features/progress/weak-topics";
import {
  summarizeLatest,
  summarizeWeekly,
  testPage,
} from "@/features/tests/summaries";
import type { WeeklyVariant } from "@/features/variants/weekly";
import { getProfileId } from "@/server/profile";

export async function loadWeak(examId: string) {
  return weakTopics(
    await getTaskStats(await getProfileId()),
    examOf(examId).topics,
  );
}

export async function loadHistory(examId: string) {
  return testPage(await getProfileId(), examId, 0, await getLocale());
}

export async function loadLatest(examId: string, variantIds: string[]) {
  return summarizeLatest(
    await getProfileId(),
    examId,
    variantIds,
    await getLocale(),
  );
}

export async function loadWeeklyTest(examId: string, weekly: WeeklyVariant) {
  return summarizeWeekly(
    await getProfileId(),
    examId,
    weekly,
    await getLocale(),
  );
}
