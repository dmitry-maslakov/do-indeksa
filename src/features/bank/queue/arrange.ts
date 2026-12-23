import { differenceBy, omit, unionBy } from "es-toolkit";
import { visitGapMs } from "@/features/progress/learning/rhythm";
import type { Queue, QueueRow } from "./queue";

type Lists = Pick<Queue, "visit" | "upcoming">;

export const sections = ["visit", "upcoming"] as const;

export const listed = (queue: Lists, id: string) =>
  sections.some((key) => queue[key].some((row) => row.id === id));

export function arrange<Q extends Lists>(queue: Q, current: string): Q {
  if (queue.visit.some((row) => row.id === current)) return queue;
  const row = queue.upcoming.find((r) => r.id === current);
  if (!row) return queue;
  return {
    ...queue,
    visit: [...queue.visit, omit(row, ["reason"])],
    upcoming: queue.upcoming.filter((r) => r.id !== current),
  };
}

const idOf = (row: QueueRow) => row.id;

export function keepVisit(shown: Queue, next: Queue): Queue {
  const otherStudent = shown.owner && shown.owner !== next.owner;
  if (otherStudent || next.at - shown.at >= visitGapMs) return next;
  const visit = unionBy(shown.visit, next.visit, idOf).map(
    (row) => next.visit.find((r) => r.id === row.id) ?? row,
  );
  return {
    ...next,
    visit,
    upcoming: differenceBy(next.upcoming, visit, idOf),
  };
}

export const shownUpcoming = 5;

export function progressOf({ visit }: Lists, current: string) {
  const index = visit.findIndex((row) => row.id === current);
  if (index < 0) return undefined;
  return {
    position: index + 1,
    right: visit.slice(0, index).filter((row) => row.status === "solved")
      .length,
  };
}
