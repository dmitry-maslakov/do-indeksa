import "server-only";
import { escapeRegExp, memoize, sortBy } from "es-toolkit";
import type { inferParserType } from "nuqs/server";
import { examOf } from "@/features/catalog/exams";
import { type Level, levelOf } from "@/features/catalog/level";
import type { ExamSource } from "@/features/catalog/source";
import { bankOf, sourceIn } from "@/features/catalog/tasks";
import { topicName } from "@/features/catalog/topics";
import type { TaskStatuses } from "@/features/progress/status";
import { routing } from "@/i18n/routing";
import { fold } from "@/lib/text";
import type { bankParsers } from "./params";

export type BankQuery = Partial<inferParserType<typeof bankParsers>>;

export interface TaskSummary {
  id: string;
  number: number | null;
  topic: string;
  level: Level;
  exam: ExamSource | null;
}

interface Entry {
  summary: TaskSummary;
  text: string;
  own: boolean;
}

const entriesOf = memoize((examId: string) => {
  const { topics, placeTopics, numberOf } = examOf(examId);
  const entries: Entry[] = bankOf(examId).tasks.map((task) => ({
    summary: {
      id: task.id,
      number: numberOf(task.topic),
      topic: task.topic,
      level: levelOf(task.difficulty),
      exam: sourceIn(examId, task),
    },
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
  return sortBy(entries, [(e) => placeOf(e.summary)]);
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

export function findTasks(
  examId: string,
  { q, number, topic, source, level, status }: BankQuery,
  statuses: TaskStatuses = new Map(),
) {
  const patterns = q ? patternsOf(q) : [];
  return entriesOf(examId)
    .filter(
      ({ summary, text, own }) =>
        patterns.every((pattern) => pattern.test(text)) &&
        (topic ? summary.topic === topic : own) &&
        (!source || isFrom(source, summary)) &&
        (!level || summary.level === level) &&
        (!number || summary.number === number) &&
        (!status || (statuses.get(summary.id) ?? "new") === status),
    )
    .map(({ summary }) => summary);
}

export const hasPapers = memoize((examId: string) =>
  entriesOf(examId).some(({ summary }) => isFrom("exam", summary)),
);
