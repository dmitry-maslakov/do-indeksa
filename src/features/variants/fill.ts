import type { Task } from "content-collections";
import { minBy, shuffle } from "es-toolkit";

export type Candidate = Pick<Task, "id" | "topic" | "difficulty">;

export function fill(places: number[][], pool: Candidate[]) {
  const left = new Set(shuffle(pool));
  const used = new Map<string, number>();
  const hardestFirst = places.toReversed().flatMap((difficulties) => {
    const fitting = [...left].filter((t) =>
      difficulties.includes(t.difficulty),
    );
    const task = minBy(fitting, (t) => used.get(t.topic) ?? 0);
    if (!task) return [];
    left.delete(task);
    used.set(task.topic, (used.get(task.topic) ?? 0) + 1);
    return task.id;
  });
  return hardestFirst.toReversed();
}
