import "server-only";
import { uniq } from "es-toolkit";
import { firstPicks } from "@/features/bank/queue/queue";
import { findTasks } from "@/features/bank/search";
import { examOf } from "@/features/catalog/exams";

const picksPerTopic = 25;

export async function firstTasks(examId: string) {
  const picks = await Promise.all(
    examOf(examId).topics.map((topic) =>
      firstPicks(examId, topic, picksPerTopic),
    ),
  );
  const papers = findTasks(examId, { source: "exam" }).map((task) => task.id);
  return uniq([...papers, ...picks.flat()]);
}
