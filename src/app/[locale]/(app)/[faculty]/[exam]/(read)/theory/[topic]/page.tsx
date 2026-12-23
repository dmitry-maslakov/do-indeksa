import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { examWords } from "@/features/catalog/exam-words";
import { canonicalHref } from "@/features/catalog/exams";
import { topicName } from "@/features/catalog/topics";
import { getTheory, methodsOf, theories } from "@/features/theory/theory";
import { TheoryMarkdown } from "@/features/theory/theory-markdown";
import { untranslated } from "@/i18n/alternates";
import { type ExamStaticParams, prerendered } from "@/lib/prerender";
import { examAt } from "../../../_components/exam-at";
import { TopicHero } from "./_components/hero";
import { BackBar, PhoneTabs } from "./_components/phone-nav";
import { TheoryArticle } from "./_components/theory-article";

export function generateStaticParams({ params }: ExamStaticParams) {
  const examId = examAt(params);
  const own = theories.filter((t) => getTheory(examId, t.topic));
  return prerendered(params.locale, own, theories).map((t) => ({
    topic: t.topic,
  }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/[faculty]/[exam]/theory/[topic]">): Promise<Metadata> {
  const { topic, ...exam } = await params;
  const examId = examAt(exam);
  const theory = getTheory(examId, topic);
  if (!theory) return {};
  const [meta, locale] = await Promise.all([
    getTranslations("Metadata"),
    getLocale(),
  ]);
  const name = topicName(topic, locale);
  return {
    title: meta("theoryTopic", { topic: name }),
    description: meta("theoryTopicDescription", {
      ...(await examWords(examId, locale)),
      topic: name,
      sections: theory.sections.map((s) => s.title).join(", "),
    }),
    ...untranslated(canonicalHref(theory, `/theory/${topic}`), locale),
  };
}

export default async function TheoryTopicPage({
  params,
}: PageProps<"/[locale]/[faculty]/[exam]/theory/[topic]">) {
  const { topic, ...exam } = await params;
  const examId = examAt(exam);
  const theory = getTheory(examId, topic);
  if (!theory) notFound();
  const t = await getTranslations("Theory");

  return (
    <>
      <BackBar href="/theory" label={t("title")} />
      <TheoryArticle
        topic={topic}
        page="topic"
        className="flex flex-col gap-7.5 md:gap-10"
      >
        <TopicHero examId={examId} topic={topic} />
        <PhoneTabs
          topic={topic}
          methods={methodsOf(examId, topic).length}
          active="theory"
        />
        <TheoryMarkdown
          source={theory.content}
          images={theory.images}
          variant="topic"
        />
      </TheoryArticle>
    </>
  );
}
