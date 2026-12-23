import "server-only";
import type { Task } from "content-collections";
import { memoize } from "es-toolkit";
import { examOf } from "@/features/catalog/exams";
import { bankOf, getTask } from "@/features/catalog/tasks";
import { inExamOrder } from "@/features/variants/variants";
import {
  type ComposeMode,
  compose,
  drawByDifficulty,
  drawByTopic,
  swap,
} from "./compose";

interface ComposeInput {
  mode: ComposeMode;
  topics: string[];
  size?: number;
}

const isRanked = (examId: string) => examOf(examId).rankedPlaces.length > 0;

const ownTasks = memoize((examId: string) => {
  const pool = bankOf(examId).testIdsByTopic;
  return examOf(examId)
    .topics.flatMap((topic) => pool.get(topic) ?? [])
    .flatMap((id) => getTask(id) ?? []);
});

function drawFor(examId: string, size: number) {
  const { placeTopics, rankedPlaces } = examOf(examId);
  if (!isRanked(examId)) {
    const byTopic = bankOf(examId).testIdsByTopic;
    const byPosition = placeTopics.map((topic) => byTopic.get(topic) ?? []);
    return drawByTopic({ byPosition, byTopic }, size);
  }
  const places = rankedPlaces.map((p) => p.difficulty);
  return drawByDifficulty({ places, tasks: ownTasks(examId) }, size);
}

export const composeTaskIds = (
  examId: string,
  { mode, topics, size = examOf(examId).positions.length }: ComposeInput,
) => {
  const { ids, fallback } = compose(drawFor(examId, size), mode, topics);
  return { ids: inExamOrder(examId, ids), fallback };
};

function swapPools(examId: string): (task: Task) => string[][] {
  if (!isRanked(examId)) {
    const pool = bankOf(examId).testIdsByTopic;
    return ({ topic }) => [pool.get(topic) ?? []];
  }
  const own = ownTasks(examId);
  return ({ topic, difficulty }) => {
    const same = own.filter((t) => t.difficulty === difficulty);
    const pools = [same.filter((t) => t.topic === topic), same];
    return pools.map((pool) => pool.map((t) => t.id));
  };
}

export const swapIds = (examId: string, ids: string[]) => {
  const poolsOf = swapPools(examId);
  return ids.map((id, i) => {
    const task = getTask(id);
    const pools = task ? poolsOf(task) : [];
    return pools.map((pool) => swap(pool, ids, i)).find(Boolean);
  });
};
