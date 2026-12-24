import { uniq } from "es-toolkit";
import type { CSSProperties } from "react";
import { examOf } from "@/features/catalog/exams";
import type { TopicState } from "@/features/progress/learning/status/topic-status";

const demo: { state: TopicState; fill: number }[] = [
  { state: "mastered", fill: 1 },
  { state: "mastered", fill: 1 },
  { state: "review", fill: 1 },
  { state: "inProgress", fill: 0.7 },
  { state: "warming", fill: 0.25 },
  { state: "notStarted", fill: 0 },
  { state: "inProgress", fill: 0.45 },
];

export const stateAt = (i: number) =>
  demo[i] ?? { state: "notStarted" as const, fill: 0 };

export const delayed = (seconds: number) =>
  ({ "--delay": `${seconds}s` }) as CSSProperties;

export function sampleTopics(sample: string) {
  const { placeTopics, topics } = examOf(sample);
  return placeTopics.length > 0 ? uniq(placeTopics) : topics;
}

export const stuckTopic = (sample: string) =>
  sampleTopics(sample)[demo.findIndex((d) => d.state === "warming")];
