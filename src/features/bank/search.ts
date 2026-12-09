import "server-only";
import { memoize, orderBy, uniq } from "es-toolkit";
import type { inferParserType } from "nuqs/server";
import { examOf } from "@/features/catalog/exams";
import { examSource } from "@/features/catalog/source";
import { bankOf, summarize, type TaskSummary } from "@/features/catalog/tasks";
import type { TaskStatuses } from "@/features/progress/status";
import { fold } from "@/lib/text";
import type { bankParsers } from "./params";

export type BankQuery = Partial<inferParserType<typeof bankParsers>>;

interface Entry {
  summary: TaskSummary;
  text: string;
  exam: boolean;
  own: boolean;
}

const ordersOf = memoize((examId: string) => {
  const { topics, placeTopics } = examOf(examId);
  const entries: Entry[] = bankOf(examId).tasks.map((task) => ({
    summary: summarize(examId, task),
    text: fold(`${task.id} ${task.text} ${task.source}`),
    exam: examSource(task.source) !== null,
    own: topics.includes(task.topic),
  }));
  const placeOf = ({ number, topic }: TaskSummary) =>
    placeTopics.length > 0 ? number : topics.indexOf(topic);
  const sortedBy = (order: -1 | 0 | 1) =>
    orderBy(
      entries,
      [(e) => order * e.summary.difficulty, (e) => placeOf(e.summary)],
      ["asc"],
    );
  return { number: sortedBy(0), easy: sortedBy(1), hard: sortedBy(-1) };
});

export function searchBank(
  examId: string,
  { q, number, topic, source, level, sort }: BankQuery,
) {
  const query = q && fold(q);
  const sorted = ordersOf(examId)[sort ?? "number"];
  return sorted
    .filter(
      ({ summary, text, exam, own }) =>
        (!query || text.includes(query)) &&
        (topic ? summary.topic === topic : own) &&
        (!source || exam === (source === "exam")) &&
        (!level || summary.level === level) &&
        (!number || summary.number === number),
    )
    .map(({ summary }) => summary);
}

export function filterByStatus(
  found: TaskSummary[],
  status: BankQuery["status"],
  statuses?: TaskStatuses,
) {
  if (!status || !statuses) return found;
  return found.filter((t) => (statuses.get(t.id) ?? "new") === status);
}

export const findTasks = (
  examId: string,
  filters: BankQuery,
  statuses?: TaskStatuses,
) => filterByStatus(searchBank(examId, filters), filters.status, statuses);

export const paperFaculties = memoize((examId: string) => {
  const { facultyShort } = examOf(examId);
  const shorts = searchBank(examId, { source: "exam" }).map(({ exam }) =>
    exam?.faculty === "own" ? facultyShort : exam?.faculty,
  );
  return uniq(shorts).join(", ");
});
