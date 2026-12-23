import { range, sample, shuffle } from "es-toolkit";
import { type Candidate, fill } from "./fill";

export const composeModes = ["exam", "topics"] as const;
export type ComposeMode = (typeof composeModes)[number];

type Draw = (topics?: string[]) => string[];

export function compose(draw: Draw, mode: ComposeMode, topics: string[]) {
  const ids = draw(mode === "topics" ? topics : undefined);
  return ids.length > 0
    ? { ids, fallback: false }
    : { ids: draw(), fallback: true };
}

interface TopicPool {
  byPosition: string[][];
  byTopic: Map<string, string[]>;
}

export const drawByTopic =
  ({ byPosition, byTopic }: TopicPool, size: number): Draw =>
  (topics) => {
    const chosen = topics?.flatMap((t) => byTopic.get(t) ?? []);
    const groups = chosen?.map((id) => [id]) ?? byPosition;
    const filled = groups.filter((group) => group.length > 0);
    const drawn = new Set(shuffle(range(filled.length)).slice(0, size));
    return filled.flatMap((group, i) => (drawn.has(i) ? sample(group) : []));
  };

interface RankedPool {
  places: number[][];
  tasks: Candidate[];
}

function spread<T>(items: T[], size: number) {
  const upTo = (i: number) => Math.floor((i * size) / items.length);
  return items.filter((_, i) => upTo(i) < upTo(i + 1));
}

export const drawByDifficulty =
  ({ places, tasks }: RankedPool, size: number): Draw =>
  (topics) =>
    fill(
      spread(places, size),
      tasks.filter((t) => !topics || topics.includes(t.topic)),
    );

export function swap(same: string[], ids: string[], index: number) {
  const at = same.indexOf(ids[index] ?? "");
  const next = [...same.slice(at + 1), ...same.slice(0, at)].find(
    (id) => !ids.includes(id),
  );
  return next === undefined ? undefined : ids.with(index, next);
}
