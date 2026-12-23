import { lowerFirst } from "es-toolkit";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PersonalBoundary } from "@/components/personal-boundary";
import { findTasks } from "@/features/bank/search";
import { examWords } from "@/features/catalog/exam-words";
import { examOf, inExam } from "@/features/catalog/exams";
import { topicName } from "@/features/catalog/topics";
import { alternates } from "@/i18n/alternates";
import { examAt } from "../../_components/exam-at";
import { Bank, BankResults } from "./_components/bank-results";

const namedTopics = 3;

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/[faculty]/[exam]/bank">): Promise<Metadata> {
  const [t, locale] = await Promise.all([
    getTranslations("Metadata"),
    getLocale(),
  ]);
  const examId = examAt(await params);
  const words = await examWords(examId, locale);
  return {
    title: t("bankTitle", words),
    description: t("bankDescription", {
      ...words,
      topics: examOf(examId)
        .topics.slice(0, namedTopics)
        .map((topic) => lowerFirst(topicName(topic, locale)))
        .join(", "),
    }),
    alternates: alternates(inExam(examId, "/bank"), locale),
  };
}

export default async function BankPage({
  params,
  searchParams,
}: PageProps<"/[locale]/[faculty]/[exam]/bank">) {
  const t = await getTranslations("Bank");
  const examId = examAt(await params);

  return (
    <>
      <h1 className="sr-only">{t("title")}</h1>
      <PersonalBoundary>
        <Suspense
          fallback={
            <BankResults
              examId={examId}
              filters={{}}
              tasks={findTasks(examId, {})}
            />
          }
        >
          <Bank examId={examId} topic={null} searchParams={searchParams} />
        </Suspense>
      </PersonalBoundary>
    </>
  );
}
