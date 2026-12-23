import "server-only";
import { sortBy } from "es-toolkit";
import { findTasks } from "@/features/bank/search";

const shellsPerTopic = 25;

export function firstTasks(examId: string) {
  const ours = Map.groupBy(
    findTasks(examId, { source: "ours" }),
    (t) => t.topic,
  );
  return [
    ...findTasks(examId, { source: "exam" }),
    ...[...ours.values()].flatMap((group) =>
      sortBy(group, ["difficulty"]).slice(0, shellsPerTopic),
    ),
  ];
}
