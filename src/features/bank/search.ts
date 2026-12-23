import "server-only";
import { escapeRegExp, memoize, orderBy } from "es-toolkit";
import type { inferParserType } from "nuqs/server";
import { examOf } from "@/features/catalog/exams";
import {
  bankOf,
  isOwnPaper,
  summarize,
  type TaskSummary,
} from "@/features/catalog/tasks";
import { topicName } from "@/features/catalog/topics";
import type { TaskStatuses } from "@/features/progress/status";
import { routing } from "@/i18n/routing";
import { fold } from "@/lib/text";
import type { bankParsers } from "./params";

export type BankQuery = Partial<inferParserType<typeof bankParsers>>;

interface Entry {
  summary: TaskSummary;
  text: string;
  own: boolean;
}

const ordersOf = memoize((examId: string) => {
  const { topics, placeTopics } = examOf(examId);
  const entries: Entry[] = bankOf(examId).tasks.map((task) => ({
    summary: summarize(examId, task),
    text: fold(
      [
        task.id,
        task.text,
        task.source,
        ...routing.locales.map((locale) => topicName(task.topic, locale)),
      ].join(" "),
    ),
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

const isFrom = (source: BankQuery["source"], { exam }: TaskSummary) =>
  source === "exam" ? exam?.faculty === "own" : exam === null;

const ending = /(?:a[^aeiou]|[ai]ma|[oe]m|i[hm]|o[gj]|[aeiou])$/;

function stemOf(word: string) {
  if (word.length > 3 && word.endsWith("ao")) return word.slice(0, -2);
  const stem = word.replace(ending, "");
  return stem.length >= 4 ? stem : word;
}

function patternOf(term: string) {
  if (/^[a-z]+$/.test(term)) return new RegExp(`(?<![a-z])${stemOf(term)}`);
  const start = /^\d/.test(term) ? "(?<!\\d)" : "";
  const end = /\d$/.test(term) ? "(?!\\d)" : "";
  return new RegExp(`${start}${escapeRegExp(term)}${end}`);
}

function patternsOf(query: string) {
  const text = fold(query);
  if (/[\\^_{}=+*/<>$]/.test(text)) return [new RegExp(escapeRegExp(text))];
  const terms = text.match(/[a-z]+\s+\d{1,2}(?!\S)|\S+/g) ?? [];
  return terms.map(patternOf);
}

export function searchBank(
  examId: string,
  { q, number, topic, source, level, sort }: BankQuery,
) {
  const patterns = q ? patternsOf(q) : [];
  const sorted = ordersOf(examId)[sort ?? "number"];
  return sorted
    .filter(
      ({ summary, text, own }) =>
        patterns.every((pattern) => pattern.test(text)) &&
        (topic ? summary.topic === topic : own) &&
        (!source || isFrom(source, summary)) &&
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

export const hasPapers = memoize((examId: string) =>
  bankOf(examId).tasks.some((task) => isOwnPaper(examId, task)),
);
