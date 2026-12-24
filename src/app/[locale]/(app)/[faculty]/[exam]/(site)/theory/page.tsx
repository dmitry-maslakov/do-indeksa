import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageTitle } from "@/components/page-title";
import { examWords } from "@/features/catalog/exam-words";
import { inExam } from "@/features/catalog/exams";
import { alternates } from "@/i18n/alternates";
import { examAt } from "../../_components/exam-at";
import { TopicList } from "./_components/topic-list";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/[faculty]/[exam]/theory">): Promise<Metadata> {
  const [t, locale] = await Promise.all([
    getTranslations("Metadata"),
    getLocale(),
  ]);
  const examId = examAt(await params);
  const words = await examWords(examId, locale);
  return {
    title: t("theoryTitle", words),
    description: t("theoryDescription", words),
    alternates: alternates(inExam(examId, "/theory"), locale),
  };
}

export default async function TheoryPage({
  params,
}: PageProps<"/[locale]/[faculty]/[exam]/theory">) {
  const t = await getTranslations("Theory");
  const examId = examAt(await params);

  return (
    <main className="px-4 pb-9 md:px-10 md:pb-14">
      <PageTitle className="pt-4 pb-2 md:pt-6 md:text-4xl">
        {t("title")}
      </PageTitle>
      <p className="pb-6 text-muted-foreground md:pb-7 md:text-[17px]">
        {t("lead")}
      </p>
      <TopicList examId={examId} />
    </main>
  );
}
