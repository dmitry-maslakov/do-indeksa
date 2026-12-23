import { dateIn, dayMs, hourMs } from "@/lib/dates";
import type { TaskLog } from "./types";

export const visitGapMs = 4 * hourMs;

export const tasksToday = (logs: TaskLog[], now: number) =>
  logs.filter(({ submits }) =>
    submits.some(
      ({ at, tz, outcomes }) =>
        at > now - 2 * dayMs &&
        !outcomes.includes("dontKnow") &&
        dateIn(at, tz) === dateIn(now, tz),
    ),
  ).length;
