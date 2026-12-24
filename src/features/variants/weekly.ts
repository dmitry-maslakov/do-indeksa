import "server-only";
import { cacheLife } from "next/cache";
import { pointsUnit } from "@/features/catalog/exams";
import { getTask } from "@/features/catalog/tasks";
import { belgradeDate, dayNumber, mondayOf } from "@/lib/dates";
import { minutesOf, pointsOf, variantsOf } from "./variants";

export function weeklyVariant(examId: string, now = new Date()) {
  const today = belgradeDate(now);
  const monday = mondayOf(today);
  const start = dayNumber(monday);
  const week = (start + 3) / 7;
  const { weekly, curated } = variantsOf(examId);
  const variant =
    weekly.find((v) => v.week === monday) ?? curated[week % curated.length];
  if (!variant) return undefined;
  return {
    id: variant.id,
    week,
    tasks: variant.taskIds.length,
    topics: variant.taskIds.flatMap((id) => {
      const topic = getTask(id)?.topic;
      return topic ? [{ id, topic }] : [];
    }),
    hours: Math.round(minutesOf(examId, variant) / 60),
    points: pointsOf(examId, variant),
    unit: pointsUnit(examId),
    daysLeft: start + 7 - dayNumber(today),
  };
}

export async function currentWeekly(examId: string) {
  "use cache";
  cacheLife("minutes");
  return weeklyVariant(examId);
}

export type WeeklyVariant = NonNullable<ReturnType<typeof weeklyVariant>>;
