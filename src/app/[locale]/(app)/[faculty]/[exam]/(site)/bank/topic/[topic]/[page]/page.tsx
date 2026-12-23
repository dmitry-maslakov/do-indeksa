import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PersonalBoundary } from "@/components/personal-boundary";
import {
  bankPageHref,
  pageCount,
  pageOf,
  pageOffset,
} from "@/features/bank/params";
import { findTasks } from "@/features/bank/search";
import { examWords } from "@/features/catalog/exam-words";
import { inExam } from "@/features/catalog/exams";
import { bankOf } from "@/features/catalog/tasks";
import { topicName } from "@/features/catalog/topics";
import { alternates } from "@/i18n/alternates";
import { type ExamStaticParams, prerendered } from "@/lib/prerender";
import { examAt } from "../../../../../_components/exam-at";
import { Bank, BankResults } from "../../../_components/bank-results";

const pagesOf = (examId: string, topic: string) =>
  pageCount(bankOf(examId).idsByTopic.get(topic)?.length ?? 0);

function pageIn(examId: string, topic: string, value: string) {
  const page = pageOf(value);
  return page && page <= pagesOf(examId, topic) ? page : undefined;
}

export function generateStaticParams({ params }: ExamStaticParams) {
  const { idsByTopic } = bankOf(examAt(params));
  const shells = Array.from(idsByTopic.keys(), (topic) => ({
    topic,
    page: "2",
  }));
  return prerendered(params.locale, shells);
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/[faculty]/[exam]/bank/topic/[topic]/[page]">): Promise<Metadata> {
  const { topic, page: value, ...exam } = await params;
  const examId = examAt(exam);
  const page = pageIn(examId, topic, value);
  if (!page) return {};
  const [meta, locale] = await Promise.all([
    getTranslations("Metadata"),
    getLocale(),
  ]);
  const words = {
    ...(await examWords(examId, locale)),
    topic: topicName(topic, locale),
  };
  return {
    title: meta("bankTopicPage", { ...words, page }),
    description: meta("bankTopicDescription", words),
    alternates: alternates(inExam(examId, bankPageHref(topic, page)), locale),
  };
}

export default async function BankTopicPagePage({
  params,
  searchParams,
}: PageProps<"/[locale]/[faculty]/[exam]/bank/topic/[topic]/[page]">) {
  const { topic, page: value, ...exam } = await params;
  const examId = examAt(exam);
  const page = pageIn(examId, topic, value);
  if (!page) notFound();
  const offset = pageOffset(page);

  return (
    <>
      <h1 className="sr-only">{topicName(topic, await getLocale())}</h1>
      <PersonalBoundary>
        <Suspense
          fallback={
            <BankResults
              examId={examId}
              filters={{ topic }}
              tasks={findTasks(examId, { topic })}
              offset={offset}
            />
          }
        >
          <Bank
            examId={examId}
            topic={topic}
            offset={offset}
            searchParams={searchParams}
          />
        </Suspense>
      </PersonalBoundary>
    </>
  );
}
