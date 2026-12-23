import { z } from "zod";
import { maxPlaces } from "@/features/catalog/exams";
import { levels } from "@/features/catalog/level";
import { taskIdSchema } from "@/features/catalog/tasks";
import { topicIdSchema } from "@/features/catalog/topics";
import { placements } from "@/features/practice/practice-events";
import { topicReasons } from "@/features/progress/topic-progress";
import { defineEvent, type EventMap } from "@/lib/analytics-schema";
import { sorts, sources, statusFilters } from "./params";
import { algoVersion, pickReasons } from "./queue/recommendation";
import type { BankQuery } from "./search";

const position = z.int().min(1).max(maxPlaces);

const recommendationMade = defineEvent("recommendation_made", {
  surface: z.enum(placements),
  task_id: taskIdSchema,
  topic: topicIdSchema,
  algo_version: z.literal(algoVersion),
  repeat: z.boolean(),
  reason: z.enum(pickReasons),
  chance: z.number().min(0).max(1).optional(),
  slot: z.int().min(1).max(20),
  headline: z.enum(topicReasons).optional(),
  shown_id: z.uuid().optional(),
});

const bankResultsShown = defineEvent("bank_results_shown", {
  topic: topicIdSchema.optional(),
  number: position.optional(),
  source: z.enum(sources).optional(),
  level: z.enum(levels).optional(),
  status: z.enum(statusFilters).optional(),
  sort: z.enum(sorts).optional(),
  q_len: z.int().min(1).max(100).optional(),
  results: z.int().min(0),
  shown_id: z.uuid().optional(),
});

export const clientEvents = [recommendationMade, bankResultsShown] as const;

declare module "@/lib/analytics-browser" {
  interface BrowserEvents extends EventMap<typeof clientEvents> {}
}

export const resultsShown = (
  { q, topic, number, source, level, status, sort }: BankQuery,
  results: number,
) => ({
  topic: topicIdSchema.safeParse(topic).data,
  number: position.safeParse(number).data,
  source: source ?? undefined,
  level: level ?? undefined,
  status: status ?? undefined,
  sort: sort ?? undefined,
  q_len: q?.length,
  results,
});
