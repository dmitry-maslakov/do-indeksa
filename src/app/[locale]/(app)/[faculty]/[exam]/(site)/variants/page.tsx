import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PageTitle } from "@/components/page-title";
import { examWords } from "@/features/catalog/exam-words";
import { examOf, inExam } from "@/features/catalog/exams";
import { topicLook, topicName } from "@/features/catalog/topics";
import { getTaskStats } from "@/features/progress/task-stats";
import { weakTopics } from "@/features/progress/weak-topics";
import { WeeklyCard } from "@/features/tests/weekly/weekly-card";
import { variantsOf } from "@/features/variants/variants";
import { currentWeekly } from "@/features/variants/weekly";
import { alternates } from "@/i18n/alternates";
import { getProfileId } from "@/server/profile";
import { examAt } from "../../_components/exam-at";
import { CatalogTab, kindsOf, VariantTable } from "./_components/catalog-tab";
import { ComposeCard } from "./_components/compose-card";
import { SearchTabs } from "./_components/search-tabs";
import { loadWeeklyTest } from "./_components/weekly-test";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/[faculty]/[exam]/variants">): Promise<Metadata> {
  const [t, locale] = await Promise.all([
    getTranslations("Metadata"),
    getLocale(),
  ]);
  const examId = examAt(await params);
  const words = await examWords(examId, locale);
  return {
    title: t("variantsTitle", words),
    description: t("variantsDescription", words),
    alternates: alternates(inExam(examId, "/variants"), locale),
  };
}

async function loadWeak(examId: string) {
  return weakTopics(
    await getTaskStats(await getProfileId()),
    examOf(examId).topics,
  );
}

export default async function VariantsPage({
  params,
  searchParams,
}: PageProps<"/[locale]/[faculty]/[exam]/variants">) {
  const t = await getTranslations("Variants");
  const locale = await getLocale();
  const examId = examAt(await params);
  const weekly = await currentWeekly(examId);
  const exam = examOf(examId);
  const topics = exam.topics.map((topic) => ({
    id: topic,
    name: topicName(topic, locale),
    look: topicLook(topic),
  }));
  const variants = variantsOf(examId);
  const kinds = kindsOf(examId);
  const [first] = kinds;
  const tabs = [
    ...kinds.map((kind) => ({
      value: kind,
      label: t(kind, { count: variants[kind].length }),
    })),
    { value: "history", label: t("history") },
  ];

  return (
    <main className="flex flex-col gap-4 px-4 pt-4 pb-6 md:gap-5 md:px-10 md:pt-6 md:pb-8">
      <PageTitle>{t("title")}</PageTitle>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_--spacing(85)]">
        <section className="flex min-w-0 flex-col gap-3">
          <SearchTabs
            label={t("title")}
            param="tab"
            items={tabs.map(({ value, label }, i) =>
              i === 0
                ? { href: "/variants", label }
                : { href: `/variants?tab=${value}`, label, value },
            )}
          />
          <Suspense
            fallback={
              first && <VariantTable examId={examId} kind={first} pending />
            }
          >
            <CatalogTab examId={examId} searchParams={searchParams} />
          </Suspense>
        </section>
        <aside className="contents lg:flex lg:flex-col lg:gap-5">
          {weekly && (
            <div className="max-lg:order-first">
              <WeeklyCard {...weekly} test={loadWeeklyTest(examId, weekly)} />
            </div>
          )}
          <ComposeCard
            size={exam.positions.length}
            topics={topics}
            weak={loadWeak(examId)}
          />
        </aside>
      </div>
    </main>
  );
}
