import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { examWords } from "@/features/catalog/exam-words";
import { examByParams, examOf, openExamParams } from "@/features/catalog/exams";
import { ExamBase } from "@/i18n/navigation";
import { examAt } from "./_components/exam-at";
import { RememberExam } from "./_components/remember-exam";

export function generateStaticParams() {
  return openExamParams;
}

export async function generateMetadata({
  params,
}: LayoutProps<"/[locale]/[faculty]/[exam]">): Promise<Metadata> {
  const id = examByParams(await params);
  if (!id) return {};
  const t = await getTranslations("Metadata");
  return {
    description: t("description", await examWords(id, await getLocale())),
  };
}

export default async function OpenExamLayout({
  children,
  params,
}: LayoutProps<"/[locale]/[faculty]/[exam]">) {
  const id = examAt(await params);
  return (
    <ExamBase path={examOf(id).path}>
      <RememberExam id={id} />
      {children}
    </ExamBase>
  );
}
