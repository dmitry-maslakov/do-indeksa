import "server-only";
import { allVariants, type Task, type Variant } from "content-collections";
import { memoize, minBy, pick, sumBy } from "es-toolkit";
import type { Locale } from "next-intl";
import type { TestRules } from "@/db/columns";
import type { RenderedChoice } from "@/features/catalog/answer/choice";
import type { TaskForm } from "@/features/catalog/answer/forms";
import type { PartLabel } from "@/features/catalog/answer/parts";
import {
  bankTopicsOf,
  examOf,
  maxPlaces,
  pointsUnit,
  testForm,
  testPenalty,
} from "@/features/catalog/exams";
import {
  type Costs,
  costsOf,
  type PointsUnit,
} from "@/features/catalog/penalty";
import {
  getTask,
  renderChoice,
  renderParts,
  renderStatement,
} from "@/features/catalog/tasks";
import { topicName } from "@/features/catalog/topics";
import { customTaskIds } from "./variant-id";

const official = allVariants
  .filter((v) => v.kind === "official")
  .sort(
    (a, b) =>
      b.year - a.year ||
      (a.mock ?? 0) - (b.mock ?? 0) ||
      (a.sitting ?? 1) - (b.sitting ?? 1),
  );

const curated = allVariants.filter(
  (v) => v.kind === "curated" || (v.kind === "weekly" && v.released),
);

const weekly = allVariants.filter((v) => v.kind === "weekly");

export const listedVariants = [...official, ...curated];

export const variantsOf = memoize((examId: string) => {
  const { test } = examOf(examId);
  const own = <V extends Variant>(variants: V[]) =>
    variants.filter((v) => v.test === test?.id);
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
    topics: v.taskIds.map((id) => getTask(id)?.topic ?? ""),
  }));

export function officialYears(...examIds: string[]) {
  const years = examIds.flatMap((id) => examPapers(id).map((p) => p.year));
  const first = Math.min(...years);
  const last = Math.max(...years);
  return years.length > 0 ? { first, last } : undefined;
}

export type ExamVariant =
  | Variant
  | { id: string; kind: "custom"; taskIds: string[] };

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

const tasksOf = (taskIds: string[]) =>
  taskIds.flatMap((id) => getTask(id) ?? []);

type SlotRules = Pick<TestRules, "penalty" | "places">;

export function slotRules(examId: string, taskIds: string[]): SlotRules {
  const tasks = tasksOf(taskIds);
  const places = placesFor(examId, tasks);
  return {
    penalty: testPenalty(examId),
    places: Object.fromEntries(
      tasks.flatMap(({ id }, index) => {
        const place = places[index];
        return place ? [[id, pick(place, ["points", "minutes"])]] : [];
      }),
    ),
  };
}

export function slotsOf(
  examId: string,
  taskIds: string[],
  { penalty, places } = slotRules(examId, taskIds),
): Slot[] {
  const unit = pointsUnit(examId);
  return tasksOf(taskIds).flatMap((task, index) => {
    const place = places[task.id];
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
  {
    formOf = () => testForm(examId),
    rules,
  }: { formOf?: (taskId: string) => TaskForm; rules?: SlotRules } = {},
): Promise<VariantTask[]> {
  const tasks = await Promise.all(
    slotsOf(examId, taskIds, rules).map(async (slot) => {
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
