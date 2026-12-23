import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { inExam } from "@/features/catalog/exams";
import { solutionsMetadata } from "@/features/variants/variant-title";
import { listedVariants, variantsOf } from "@/features/variants/variants";
import { untranslated } from "@/i18n/alternates";
import { type ExamStaticParams, prerendered } from "@/lib/prerender";
import { examAt } from "../../../../_components/exam-at";
import { SolutionsView } from "./_components/solutions-view";

export function generateStaticParams({ params }: ExamStaticParams) {
  const { listed } = variantsOf(examAt(params));
  return prerendered(params.locale, listed, listedVariants).map((v) => ({
    id: v.id,
  }));
}

const variantOf = (examId: string, id: string) =>
  variantsOf(examId).listed.find((v) => v.id === id);

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/[faculty]/[exam]/variants/[id]/solutions">): Promise<Metadata> {
  const { id, ...exam } = await params;
  const examId = examAt(exam);
  const variant = variantOf(examId, id);
  if (!variant) return {};
  const href = inExam(examId, `/variants/${id}/solutions`);
  return {
    ...(await solutionsMetadata(examId, variant)),
    ...untranslated(href, await getLocale()),
  };
}

export default async function SolutionsPage({
  params,
}: PageProps<"/[locale]/[faculty]/[exam]/variants/[id]/solutions">) {
  const { id, ...exam } = await params;
  const examId = examAt(exam);
  const variant = variantOf(examId, id);
  if (!variant) notFound();
  return (
    <main className="px-4 pb-12 md:px-10 md:pt-2 md:pb-15">
      <SolutionsView examId={examId} variant={variant} />
    </main>
  );
}
