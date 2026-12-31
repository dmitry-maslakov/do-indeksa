import type { Task } from "content-collections";
import type { Locale, useTranslations } from "next-intl";
import { examSource, paperFacts } from "@/features/catalog/source";
import { ordinalOf } from "@/features/catalog/tasks";
import { topicName } from "@/features/catalog/topics";
import { cut } from "@/lib/cut";

const subjectLength = 70;
const descriptionLength = 160;

function heading(
  examId: string,
  task: Task,
  locale: Locale,
  t: ReturnType<typeof useTranslations<never>>,
) {
  const topic = topicName(task.topic, locale);
  const exam = examSource(task.source);
  if (exam) {
    const place = t("Metadata.examTaskPlace", {
      ...exam,
      year: t("Solve.paper", paperFacts(exam)),
    });
    return { place, subject: topic };
  }
  const number = ordinalOf(examId, task.id);
  if (number === undefined) throw new Error(`unknown task ${task.id}`);
  return {
    place: t("Metadata.taskPlace", { topic, number }),
    subject: task.headline,
  };
}

export function taskHeading(
  examId: string,
  task: Task,
  locale: Locale,
  t: ReturnType<typeof useTranslations<never>>,
) {
  return t("Metadata.task", heading(examId, task, locale, t));
}

export function taskTitle(
  examId: string,
  task: Task,
  locale: Locale,
  t: ReturnType<typeof useTranslations<never>>,
) {
  const { place, subject } = heading(examId, task, locale, t);
  return t("Metadata.task", { place, subject: cut(subject, subjectLength) });
}

export function taskDescription(
  examId: string,
  task: Task,
  subject: string,
  locale: Locale,
  t: ReturnType<typeof useTranslations<never>>,
) {
  const { place } = heading(examId, task, locale, t);
  return cut(
    t("Metadata.taskDescription", {
      place,
      subject,
      exam: examSource(task.source) ? "yes" : "no",
      excerpt: task.excerpt,
    }),
    descriptionLength,
  );
}
