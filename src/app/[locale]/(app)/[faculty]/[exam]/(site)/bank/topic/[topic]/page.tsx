import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PersonalBoundary } from "@/components/personal-boundary";
import { bankHref } from "@/features/bank/params";
import { findTasks } from "@/features/bank/search";
import { examWords } from "@/features/catalog/exam-words";
import { inExam } from "@/features/catalog/exams";
import { bankOf } from "@/features/catalog/tasks";
import { topicName } from "@/features/catalog/topics";
import { alternates } from "@/i18n/alternates";
import { examAt } from "../../../../_components/exam-at";
import { Bank, BankResults } from "../../_components/bank-results";

const hasTopic = (examId: string, topic: string) =>
  bankOf(examId).idsByTopic.has(topic);

export function generateStaticParams({
  params,
}: {
  params: { faculty: string; exam: string };
}) {
  const { idsByTopic } = bankOf(examAt(params));
  return Array.from(idsByTopic.keys(), (topic) => ({ topic }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/[faculty]/[exam]/bank/topic/[topic]">): Promise<Metadata> {
  const { topic, ...exam } = await params;
  const examId = examAt(exam);
  if (!hasTopic(examId, topic)) return {};
  const [meta, locale] = await Promise.all([
    getTranslations("Metadata"),
    getLocale(),
  ]);
  const words = {
    ...(await examWords(examId, locale)),
    topic: topicName(topic, locale),
  };
  return {
    title: meta("bankTopic", words),
    description: meta("bankTopicDescription", words),
    alternates: alternates(inExam(examId, bankHref({ topic })), locale),
  };
}

export default async function BankTopicPage({
  params,
  searchParams,
}: PageProps<"/[locale]/[faculty]/[exam]/bank/topic/[topic]">) {
  const { topic, ...exam } = await params;
  const examId = examAt(exam);
  if (!hasTopic(examId, topic)) notFound();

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
            />
          }
        >
          <Bank examId={examId} topic={topic} searchParams={searchParams} />
        </Suspense>
      </PersonalBoundary>
    </>
  );
}
