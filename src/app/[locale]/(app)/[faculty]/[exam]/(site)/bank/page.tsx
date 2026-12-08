import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { findTasks } from "@/features/bank/search";
import { examAt, examNames, inExam } from "@/features/catalog/exams";
import { alternates } from "@/i18n/alternates";
import { Bank, BankResults } from "./_components/bank-results";

const integral = { q: "\\int" };

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/[faculty]/[exam]/bank">): Promise<Metadata> {
  const [t, locale] = await Promise.all([
    getTranslations("Metadata"),
    getLocale(),
  ]);
  const examId = examAt(await params);
  const names = examNames(examId, locale);
  return {
    title: t("bankTitle", names),
    description: t("bankDescription", {
      ...names,
      integrals: findTasks(examId, integral).length > 0 ? "yes" : "no",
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
    </>
  );
}
