import "server-only";
import { cacheLife } from "next/cache";
import { pointsUnit } from "@/features/catalog/exams";
import { getTask } from "@/features/catalog/tasks";
import { belgradeDate, dayMs } from "@/lib/dates";
import { minutesOf, pointsOf, variantsOf } from "./variants";

export function weeklyVariant(examId: string, now = new Date()) {
  const day = Date.parse(belgradeDate(now)) / dayMs;
  const weekday = (day + 3) % 7;
  const week = Math.floor((day + 3) / 7);
  const monday = new Date((day - weekday) * dayMs).toISOString().slice(0, 10);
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
    daysLeft: 7 - weekday,
  };
}

export async function currentWeekly(examId: string) {
  "use cache";
  cacheLife("minutes");
  return weeklyVariant(examId);
}

export type WeeklyVariant = NonNullable<ReturnType<typeof weeklyVariant>>;
