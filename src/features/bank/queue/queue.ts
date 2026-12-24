import "server-only";
import { noId } from "@/db/columns";
import { examOf } from "@/features/catalog/exams";
import { type Level, levelOf } from "@/features/catalog/level";
import type { ExamSource } from "@/features/catalog/source";
import { bankOf, getTask, sourceIn } from "@/features/catalog/tasks";
import type { Candidate } from "@/features/progress/learning/planner/contracts";
import { difficultyOf } from "@/features/progress/learning/types";
import type { Answered, Touch, TouchStatus } from "@/features/progress/status";
import { getTimeline } from "@/features/progress/student-learning";
import { getZone } from "@/features/progress/task-stats";
import {
  getOutcomes,
  getTaskStatuses,
  getTouches,
  getVisitStatuses,
} from "@/features/progress/task-statuses";
import { timeZone } from "@/lib/dates";
import { earlierGroups, type Period } from "./earlier";
import { type Pick, planQueue, startSize, upcomingSize } from "./picks";
import { type PickReason, recommendationOf } from "./recommendation";
import { similarPool } from "./similar";
import { type Preview, previewOf } from "./task-preview";
import { earlierRuns, visitOf } from "./visit";

export interface QueueRow extends Preview {
  id: string;
  exam: ExamSource | null;
  level: Level;
  status?: TouchStatus;
  before?: Answered;
  repeat?: boolean;
  reason?: PickReason;
  chance?: number;
}

export type Before = Answered | "repeat";

export interface Queue {
  owner?: string;
  at: number;
  before?: Before;
  earlier: boolean;
  visit: QueueRow[];
  upcoming: QueueRow[];
}

export interface EarlierGroup {
  key: string;
  period: Period;
  count: number;
}

export interface Earlier {
  tz: string;
  groups: EarlierGroup[];
}

interface PoolInput {
  topic: string;
  profileId: string;
  examId: string;
  current?: string;
  size?: number;
}

const topicIds = (examId: string, topic: string) =>
  bankOf(examId).idsByTopic.get(topic) ?? [];

const poolOf = (ids: string[]) =>
  ids.flatMap((id): Candidate[] => {
    const task = getTask(id);
    if (!task) return [];
    return [
      {
        taskId: id,
        topic: task.topic,
        type: task.type,
        difficulty: difficultyOf(task.difficulty),
      },
    ];
  });

const touchesIn = (touches: Touch[], ids: string[]) => {
  const own = new Set(ids);
  return touches.filter((t) => own.has(t.taskId));
};

async function readStudent(profileId: string, examId: string) {
  const [touches, statuses, timeline] = await Promise.all([
    getTouches(profileId),
    getTaskStatuses(profileId),
    getTimeline(profileId, examId),
  ]);
  return { touches, statuses, ...timeline };
}

async function plan({ topic, profileId, examId, current, size }: PoolInput) {
  const ids = topicIds(examId, topic);
  const asked = current && !ids.includes(current) ? [...ids, current] : ids;
  const student = await readStudent(profileId, examId);
  const touches = touchesIn(student.touches, asked);
  const queue = planQueue({
    ...student,
    pool: poolOf(ids),
    touches,
    current,
    size,
  });
  return { ...student, touches, queue };
}

export async function firstPicks(examId: string, topic: string, size: number) {
  const { queue } = await plan({ topic, profileId: noId, examId, size });
  return queue.upcoming.map((pick) => pick.id);
}

const rowOf = (
  examId: string,
  id: string,
  status?: TouchStatus,
): QueueRow[] => {
  const task = getTask(id);
  if (!task) return [];
  return [
    {
      id,
      ...previewOf(id),
      exam: sourceIn(examId, task),
      level: levelOf(task.difficulty),
      status,
    },
  ];
};

export async function nextTasks(
  profileId: string,
  examId: string,
  topics = examOf(examId).topics,
) {
  const student = await readStudent(profileId, examId);
  return new Map(
    topics.flatMap((topic) => {
      const ids = topicIds(examId, topic);
      const touches = touchesIn(student.touches, ids);
      const { upcoming } = planQueue({
        ...student,
        pool: poolOf(ids),
        touches,
        size: visitOf(touches, student.now).length ? upcomingSize : startSize,
      });
      const next = upcoming[0] ?? (ids[0] && { id: ids[0] });
      return next ? [[topic, next] as const] : [];
    }),
  );
}

export async function similarTask(
  profileId: string,
  examId: string,
  id: string,
) {
  const task = getTask(id);
  const shown = task && poolOf([id])[0];
  if (!task || !shown) return undefined;
  const ids = topicIds(examId, task.topic);
  const student = await readStudent(profileId, examId);
  const pool = similarPool(shown, poolOf(ids), student.statuses);
  const { upcoming } = planQueue({
    ...student,
    pool,
    touches: touchesIn(student.touches, ids),
    size: startSize,
  });
  return upcoming[0]?.id ?? pool[0]?.taskId;
}

export function startOf(
  starts: Awaited<ReturnType<typeof nextTasks>>,
  topic: string,
  surface: Parameters<typeof recommendationOf>[0],
) {
  const start = starts.get(topic);
  return {
    href: `/bank/${start?.id ?? `start/${topic}`}`,
    recommendation: recommendationOf(surface, topic, start),
  };
}

export type TopicStart = ReturnType<typeof startOf>;

export async function loadQueue(input: PoolInput): Promise<Queue> {
  const { touches, statuses: latest, queue, now } = await plan(input);
  const { current, profileId } = input;
  const statuses = await getVisitStatuses(profileId, queue.visit, queue.begun);
  const earlierOf = (id: string) => {
    const status = statuses.get(id);
    return status === "solved" || status === "wrong"
      ? undefined
      : latest.get(id);
  };
  const beforeOf = (id: string): Before | undefined =>
    queue.repeated.includes(id) ? "repeat" : earlierOf(id);
  const row = (id: string, pick?: Pick) =>
    rowOf(input.examId, id, statuses.get(id)).map((r) => ({
      ...r,
      repeat: pick?.repeat ?? queue.repeated.includes(id),
      reason: pick?.reason,
      chance: pick?.chance,
    }));
  return {
    owner: profileId === noId ? undefined : profileId,
    at: now,
    before: current === undefined ? undefined : beforeOf(current),
    earlier: earlierRuns(touches, now).length > 0,
    visit: queue.visit.flatMap((id) =>
      row(id).map((r) => ({ ...r, before: earlierOf(id) })),
    ),
    upcoming: queue.upcoming.flatMap((p) => row(p.id, p)),
  };
}

async function earlierOf(profileId: string, examId: string, topic: string) {
  const ids = topicIds(examId, topic);
  const [touches, outcomes, zone] = await Promise.all([
    getTouches(profileId),
    getOutcomes(profileId, ids),
    getZone(profileId),
  ]);
  return {
    tz: zone ?? timeZone,
    groups: earlierGroups(touchesIn(touches, ids), outcomes, Date.now(), zone),
  };
}

export async function loadEarlier(
  profileId: string,
  examId: string,
  topic: string,
): Promise<Earlier> {
  const { tz, groups } = await earlierOf(profileId, examId, topic);
  return {
    tz,
    groups: groups.map(({ key, period, tasks }) => ({
      key,
      period,
      count: tasks.length,
    })),
  };
}

export async function loadEarlierRows(
  profileId: string,
  examId: string,
  topic: string,
  group: string,
) {
  const { groups } = await earlierOf(profileId, examId, topic);
  const tasks = groups.find((g) => g.key === group)?.tasks ?? [];
  return tasks.flatMap((t) => rowOf(examId, t.id, t.result));
}
