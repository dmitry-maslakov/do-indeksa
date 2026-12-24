import { uniq, uniqBy } from "es-toolkit";
import { isPractice } from "@/db/columns";
import { chanceOf } from "@/features/progress/learning/knowledge/estimates";
import { groupOf } from "@/features/progress/learning/knowledge/task-value";
import { pickTask } from "@/features/progress/learning/pick-task";
import { isDue, isRepeat } from "@/features/progress/learning/repeats/history";
import type { Learning } from "@/features/progress/learning/state";
import type { Candidate } from "@/features/progress/learning/types";
import type { TaskStatuses, Touch } from "@/features/progress/status";
import type { PickReason } from "./recommendation";
import { visitOf } from "./visit";

export const upcomingSize = 6;

export const startSize = 1;

export interface Pick {
  id: string;
  repeat: boolean;
  reason: PickReason;
  chance: number;
}

interface Context {
  pool: Candidate[];
  learning: Learning;
  seen: Map<string, number>;
  statuses: TaskStatuses;
  now: number;
}

interface QueueInput {
  pool: Candidate[];
  learningAt: (moment: number) => Learning;
  touches: Touch[];
  statuses: TaskStatuses;
  now: number;
  current?: string;
  size?: number;
}

function pickNext(
  { pool, learning, seen, statuses, now }: Context,
  taken: Set<string>,
  picked: Candidate[],
): Pick | null {
  const open = pool.filter((t) => !taken.has(t.taskId));
  const due = (t: Candidate) => isDue(learning.tasks.get(t.taskId), now);
  const fresh = new Set(
    uniqBy(
      open.filter((t) => !seen.has(t.taskId)),
      (t) => groupOf(learning.knowledge, t.taskId),
    ),
  );
  const candidates = open.filter((t) => fresh.has(t) || due(t));
  const pickOf = (id: string, repeat: boolean, reason: PickReason) => ({
    id,
    repeat,
    reason,
    chance: chanceOf(learning.knowledge, id, now),
  });
  const best = pickTask({ learning, candidates, picked, now });
  if (best) {
    const repeat = isRepeat(best.taskId, learning, now);
    return pickOf(best.taskId, repeat, repeat ? "repeatDue" : "examGain");
  }
  const [oldest] = open
    .filter(
      (t) =>
        seen.has(t.taskId) &&
        !statuses.has(t.taskId) &&
        !learning.tasks.has(t.taskId),
    )
    .sort((a, b) => (seen.get(a.taskId) ?? 0) - (seen.get(b.taskId) ?? 0));
  return oldest ? pickOf(oldest.taskId, false, "seen") : null;
}

const seenBefore = (touches: Touch[], moment: number) =>
  new Map(
    touches.filter((t) => t.from < moment).map((t) => [t.taskId, t.from]),
  );

export function planQueue({
  pool,
  learningAt,
  touches,
  statuses,
  now,
  current,
  size = upcomingSize,
}: QueueInput) {
  const run = visitOf(touches, now);
  const begun = run[0]?.from ?? now;
  const added: Touch[] =
    current && !run.some((t) => t.taskId === current)
      ? [{ taskId: current, kind: "first", from: now, to: now }]
      : [];
  const steps = [...touches.filter((t) => t.from >= begun), ...added];
  const opened: string[] = [];
  const repeated: string[] = [];
  let upcoming: Pick[] = [];

  const topUp = (moment: number) => {
    const taken = new Set([...opened, ...upcoming.map((p) => p.id)]);
    if (upcoming.length >= size || pool.every((t) => taken.has(t.taskId)))
      return;
    const context = {
      pool,
      statuses,
      learning: learningAt(moment),
      seen: seenBefore(touches, moment),
      now: Math.min(moment, now),
    };
    const picked = [...taken].flatMap((id) =>
      pool.filter((t) => t.taskId === id),
    );
    while (upcoming.length < size) {
      const next = pickNext(context, taken, picked);
      if (!next) break;
      taken.add(next.id);
      upcoming.push(next);
      picked.push(...pool.filter((t) => t.taskId === next.id));
    }
  };

  topUp(begun);
  for (const { taskId, from } of steps) {
    if (opened.includes(taskId)) continue;
    opened.push(taskId);
    if (upcoming.some((p) => p.id === taskId && p.repeat))
      repeated.push(taskId);
    upcoming = upcoming.filter((p) => p.id !== taskId);
    topUp(from);
  }
  return {
    visit: uniq(steps.filter(isPractice).map((t) => t.taskId)),
    upcoming,
    repeated,
    begun,
  };
}
