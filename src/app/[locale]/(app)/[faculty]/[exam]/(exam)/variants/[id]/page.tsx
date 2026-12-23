import { attemptAsync } from "es-toolkit";
import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { inExam } from "@/features/catalog/exams";
import { TestScreen } from "@/features/tests/runner/test-screen";
import { findSetCode } from "@/features/variants/custom/sets";
import { variantMetadata } from "@/features/variants/variant-title";
import {
  getVariant,
  listedVariants,
  variantsOf,
} from "@/features/variants/variants";
import { redirect } from "@/i18n/navigation";
import { type ExamStaticParams, prerendered } from "@/lib/prerender";
import { reportServerError } from "@/server/report";
import { examAt } from "../../../_components/exam-at";

export const instant = false;

export function generateStaticParams({ params }: ExamStaticParams) {
  const { listed } = variantsOf(examAt(params));
  return prerendered(params.locale, listed, listedVariants).map((v) => ({
    id: v.id,
  }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/[faculty]/[exam]/variants/[id]">) {
  const { id, ...exam } = await params;
  const examId = examAt(exam);
  const variant = getVariant(examId, id);
  if (!variant) return {};
  return {
    ...(await variantMetadata(examId, variant)),
    robots: { index: false },
  };
}

export default async function VariantPage({
  params,
}: PageProps<"/[locale]/[faculty]/[exam]/variants/[id]">) {
  const { id, ...exam } = await params;
  const examId = examAt(exam);
  const variant = getVariant(examId, id);
  if (!variant) notFound();
  if (variant.kind === "custom") {
    const [error, code] = await attemptAsync(() =>
      findSetCode(variant.taskIds),
    );
    if (error) reportServerError(error);
    if (code)
      redirect({
        href: inExam(examId, `/v/${code}`),
        locale: await getLocale(),
      });
  }
  return <TestScreen examId={examId} variant={variant} />;
}
