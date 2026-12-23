import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PersonalBoundary } from "@/components/personal-boundary";
import { examWords } from "@/features/catalog/exam-words";
import { examOf } from "@/features/catalog/exams";
import { currentWeekly } from "@/features/variants/weekly";
import { alternates } from "@/i18n/alternates";
import { examAt } from "../_components/exam-at";
import { Home } from "./_components/home";
import { OneTapGate } from "./_components/one-tap-gate";
import { loadHome } from "./_components/personal";

async function homeTitle(params: Promise<{ faculty: string; exam: string }>) {
  const [t, locale] = await Promise.all([
    getTranslations("Metadata"),
    getLocale(),
  ]);
  return t("examHomeTitle", await examWords(examAt(await params), locale));
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/[faculty]/[exam]">): Promise<Metadata> {
  const exam = examOf(examAt(await params));
  return {
    title: { absolute: await homeTitle(params) },
    alternates: alternates(exam.path, await getLocale()),
  };
}

export default async function HomePage({
  params,
}: PageProps<"/[locale]/[faculty]/[exam]">) {
  const examId = examAt(await params);
  const weekly = await currentWeekly(examId);

  return (
    <>
      <h1 className="sr-only">{await homeTitle(params)}</h1>
      <Home
        examId={examId}
        weekly={weekly}
        personal={loadHome(examId, weekly)}
      />
      <PersonalBoundary fallback={null}>
        <Suspense>
          <OneTapGate />
        </Suspense>
      </PersonalBoundary>
    </>
  );
}
