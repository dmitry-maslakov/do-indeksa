import type { Task } from "content-collections";
import type { Locale, useTranslations } from "next-intl";
import { examSource } from "@/features/catalog/source";
import { ordinalOf } from "@/features/catalog/tasks";
import { topicName } from "@/features/catalog/topics";
import { cut } from "@/lib/cut";

const subjectLength = 70;
const descriptionLength = 160;

function heading(
  examId: string,
  task: Task,
  locale: Locale,
  meta: ReturnType<typeof useTranslations<"Metadata">>,
) {
  const topic = topicName(task.topic, locale);
  const exam = examSource(task.source);
  if (exam) {
    const place = meta("examTaskPlace", { ...exam, year: String(exam.year) });
    return { place, subject: topic };
  }
  const number = ordinalOf(examId, task.id);
  if (number === undefined) throw new Error(`unknown task ${task.id}`);
  return {
    place: meta("taskPlace", { topic, number }),
    subject: task.headline,
  };
}

export function taskHeading(
  examId: string,
  task: Task,
  locale: Locale,
  meta: ReturnType<typeof useTranslations<"Metadata">>,
) {
  return meta("task", heading(examId, task, locale, meta));
}

export function taskTitle(
  examId: string,
  task: Task,
  locale: Locale,
  meta: ReturnType<typeof useTranslations<"Metadata">>,
) {
  const { place, subject } = heading(examId, task, locale, meta);
  return meta("task", { place, subject: cut(subject, subjectLength) });
}

export function taskDescription(
  examId: string,
  task: Task,
  subject: string,
  locale: Locale,
  meta: ReturnType<typeof useTranslations<"Metadata">>,
) {
  const { place } = heading(examId, task, locale, meta);
  return cut(
    meta("taskDescription", {
      place,
      subject,
      exam: examSource(task.source) ? "yes" : "no",
      excerpt: task.excerpt,
    }),
    descriptionLength,
  );
}
