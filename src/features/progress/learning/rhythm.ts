import { dateIn } from "@/lib/dates";
import type { TaskActivity } from "./types";

export const tasksToday = (activity: TaskActivity[], now: number) =>
  new Set(
    activity
      .filter(({ at, tz }) => dateIn(at, tz) === dateIn(now, tz))
      .map((a) => a.taskId),
  ).size;
