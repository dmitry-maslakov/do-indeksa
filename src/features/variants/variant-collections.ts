import { defineCollection } from "@content-collections/core";
import { z } from "zod";
import { servesTest } from "@/features/catalog/answer/forms";
import {
  exams,
  faculties,
  tasks,
  tests,
} from "@/features/catalog/catalog-collections";
import {
  isoDate,
  paperExams,
  root,
  withIds,
  year,
} from "@/features/catalog/content-build";
import {
  officialTaskProblem,
  paperProblem,
  placeProblem,
  testTaskProblem,
  weekOf,
} from "@/features/catalog/content-rules";

const variantFields = {
  test: z.string(),
  original: z.url().optional(),
  taskIds: z.array(z.string()).min(1),
};

export const variants = defineCollection({
  name: "variants",
  directory: `${root}/variants`,
  include: "*.yaml",
  parser: "yaml",
  schema: z.discriminatedUnion("kind", [
    z.strictObject({
      ...variantFields,
      kind: z.literal("official"),
      year,
      sitting: z.int().min(2).max(9).optional(),
      mock: z.int().min(1).max(9).optional(),
      held: isoDate.optional(),
    }),
    z.strictObject({
      ...variantFields,
      kind: z.literal("curated"),
      title: z.string().min(1),
    }),
    z.strictObject({
      ...variantFields,
      kind: z.literal("weekly"),
      title: z.string().min(1),
      released: z.boolean().default(false),
    }),
  ]),
  transform: async (variant, { documents, collection }) => {
    const origin = variant._meta.filePath;
    const id = variant._meta.path;
    if (variant.kind === "official") {
      const others = withIds(await collection.documents())
        .filter((v) => v.kind === "official")
        .filter((v) => v.test === variant.test && v.id !== id);
      const problem = paperProblem(variant, others);
      if (problem) throw new Error(`${origin}: ${problem}`);
    }
    const weekly = variant.kind === "weekly";
    const week = weekly ? weekOf(id, variant.test) : undefined;
    if (weekly && !week) {
      throw new Error(
        `${origin}: a weekly variant is named nedelja-<Monday> or nedelja-<Monday>-${variant.test}`,
      );
    }
    const test = documents(tests).find((t) => t._meta.path === variant.test);
    if (!test) throw new Error(`${origin}: unknown test "${variant.test}"`);
    const tasksById = new Map(withIds(documents(tasks)).map((t) => [t.id, t]));
    const examRecords = paperExams(documents(exams), documents(faculties));
    if (variant.taskIds.length !== test.positions.length) {
      throw new Error(`${origin}: expected ${test.positions.length} tasks`);
    }
    if (new Set(variant.taskIds).size !== variant.taskIds.length) {
      throw new Error(`${origin}: a task is listed twice`);
    }
    variant.taskIds.forEach((taskId, i) => {
      const task = tasksById.get(taskId);
      if (!task) throw new Error(`${origin}: unknown task "${taskId}"`);
      if (!servesTest(test.answers, task)) {
        throw new Error(`${origin}: "${taskId}" has no options`);
      }
      if (test.options && task.choice?.options.length !== test.options) {
        throw new Error(`${origin}: "${taskId}" needs ${test.options} options`);
      }
      const foreign = testTaskProblem(variant.test, task, examRecords);
      if (foreign) throw new Error(`${origin}: ${foreign}`);
      const misprinted =
        variant.kind === "official" &&
        officialTaskProblem(task, { ...variant, position: i + 1 }, examRecords);
      if (misprinted) throw new Error(`${origin}: ${misprinted}`);
      if (week && taskId !== `${id}-${String(i + 1).padStart(2, "0")}`) {
        throw new Error(`${origin}: task ${i + 1} is named ${id}-NN`);
      }
      const place = test.positions[i];
      const misplaced = place && placeProblem(place, task);
      if (misplaced) throw new Error(`${origin}: "${taskId}" ${misplaced}`);
      if (week && place && "topic" in place && task.difficulty < 3) {
        throw new Error(`${origin}: "${taskId}" is easier than difficulty 3`);
      }
    });
    return { ...variant, id, week };
  },
});
