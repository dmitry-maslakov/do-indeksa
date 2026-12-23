import "server-only";
import { allVariants, type Task, type Variant } from "content-collections";
import { memoize, minBy, sumBy } from "es-toolkit";
import type { Locale } from "next-intl";
import type { RenderedChoice } from "@/features/catalog/choice";
import {
  bankTopicsOf,
  examOf,
  examRecord,
  maxPlaces,
  pointsUnit,
  testForm,
  testPenalty,
} from "@/features/catalog/exams";
import type { AnswerForm } from "@/features/catalog/forms";
import type { PartLabel } from "@/features/catalog/parts";
import {
  type Costs,
  costsOf,
  type PointsUnit,
} from "@/features/catalog/penalty";
import {
  bankOf,
  getTask,
  renderChoice,
  renderParts,
  renderStatement,
} from "@/features/catalog/tasks";
import { topicName } from "@/features/catalog/topics";
import { customTaskIds } from "./variant-id";

const official = allVariants
  .filter((v) => v.kind === "official")
  .sort((a, b) => (b.year ?? 0) - (a.year ?? 0));

const curated = allVariants.filter(
  (v) => v.kind === "curated" || (v.kind === "weekly" && v.released),
);

const weekly = allVariants.filter((v) => v.kind === "weekly");

export const listedVariants = [...official, ...curated];

export const variantsOf = memoize((examId: string) => {
  const { tests } = examRecord(examId);
  const own = (variants: Variant[]) =>
    variants.filter((v) => tests.includes(v.test));
  return {
    all: own(allVariants),
    official: own(official),
    curated: own(curated),
    weekly: own(weekly),
    listed: own(listedVariants),
  };
});

export const examPapers = (examId: string) =>
  variantsOf(examId).official.map((v) => ({
    ...v,
    year: v.year ?? 0,
    topics: v.taskIds.map((id) => getTask(id)?.topic ?? ""),
  }));

export function officialYears(...examIds: string[]) {
  const years = examIds.flatMap((id) => examPapers(id).map((p) => p.year));
  const first = Math.min(...years);
  const last = Math.max(...years);
  return years.length && first ? { first, last } : undefined;
}

export interface ExamVariant
  extends Pick<Variant, "id">,
    Partial<Pick<Variant, "title" | "year" | "original" | "test">> {
  kind: Variant["kind"] | "custom";
  taskIds: string[];
}

export const testPool = (examId: string) => bankOf(examId).testIdsByTopic;

export const positionPools = (examId: string) => {
  const pool = testPool(examId);
  return examOf(examId).placeTopics.map((topic) => pool.get(topic) ?? []);
};

export const isVariant = (id: string) =>
  allVariants.some((v) => v.id === id) ||
  customTaskIds(id, maxPlaces, getTask) !== undefined;

export function getVariant(
  examId: string,
  id: string,
): ExamVariant | undefined {
  const variant = variantsOf(examId).all.find((v) => v.id === id);
  if (variant) return variant;
  const taskIds = customTaskIds(id, examOf(examId).positions.length, getTask);
  if (taskIds)
    return { id, kind: "custom", taskIds: inExamOrder(examId, taskIds) };
}

export const inExamOrder = (examId: string, ids: string[]) => {
  const topics = bankTopicsOf(examId);
  const ranked = examOf(examId).rankedPlaces.length > 0;
  const rank = (id: string) => {
    const task = getTask(id);
    return ranked ? (task?.difficulty ?? 0) : topics.indexOf(task?.topic ?? "");
  };
  return ids.toSorted((a, b) => rank(a) - rank(b));
};

export interface Slot {
  taskId: string;
  number: number;
  topic: string;
  points: number;
  unit: PointsUnit;
  minutes: number;
  scoring: Task["scoring"];
  costs?: Costs;
}

function placesFor(examId: string, tasks: Task[]) {
  const { positions, rankedPlaces } = examOf(examId);
  if (tasks.length >= rankedPlaces.length) return positions;
  return tasks.map(({ difficulty }) =>
    minBy(rankedPlaces, (place) =>
      Math.min(...place.difficulty.map((d) => Math.abs(d - difficulty))),
    ),
  );
}

export function slotsOf(examId: string, taskIds: string[]): Slot[] {
  const tasks = taskIds.flatMap((id) => getTask(id) ?? []);
  const places = placesFor(examId, tasks);
  const penalty = testPenalty(examId);
  const unit = pointsUnit(examId);
  return tasks.flatMap((task, index) => {
    const place = places[index];
    if (!place) return [];
    return {
      taskId: task.id,
      number: index + 1,
      topic: task.topic,
      points: place.points,
      unit,
      minutes: place.minutes,
      scoring: task.scoring,
      costs: penalty && costsOf(penalty, place.points),
    };
  });
}

type WithTasks = Pick<ExamVariant, "taskIds">;

export const minutesOf = (examId: string, { taskIds }: WithTasks) =>
  sumBy(slotsOf(examId, taskIds), (slot) => slot.minutes);

export const pointsOf = (examId: string, { taskIds }: WithTasks) =>
  sumBy(slotsOf(examId, taskIds), (slot) => slot.points);

export interface VariantTask extends Slot {
  topicName: string;
  statement: string;
  parts: PartLabel[];
  choice: RenderedChoice | null;
}

export async function tasksFor(
  examId: string,
  taskIds: string[],
  locale: Locale,
  formOf: (taskId: string) => AnswerForm = () => testForm(examId),
): Promise<VariantTask[]> {
  const tasks = await Promise.all(
    slotsOf(examId, taskIds).map(async (slot) => {
      const task = getTask(slot.taskId, formOf(slot.taskId));
      if (!task) return [];
      return {
        ...slot,
        topicName: topicName(slot.topic, locale),
        statement: await renderStatement(task),
        parts: await renderParts(task),
        choice: await renderChoice(task),
      };
    }),
  );
  return tasks.flat();
}
