import "server-only";
import { lowerFirst, uniq } from "es-toolkit";
import type { Locale } from "next-intl";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  examLabel,
  examNames,
  examRecord,
  examSubject,
  openExamIds,
  siteNames,
} from "./exams";

export async function subjectWords(examIds: string[], locale: Locale) {
  const [t, format] = await Promise.all([
    getTranslations({ locale, namespace: "Subjects" }),
    getFormatter({ locale }),
  ]);
  const words = examIds.map((id) => {
    const subject = examSubject(id);
    return subject
      ? t("name", { subject })
      : lowerFirst(examLabel(examRecord(id), locale));
  });
  return format.list(uniq(words));
}

export const examWords = async (id: string, locale: Locale) => ({
  ...examNames(id, locale),
  subject: await subjectWords([id], locale),
});

export const siteWords = async (locale: Locale) => ({
  ...siteNames(locale),
  subject: await subjectWords(openExamIds, locale),
});
