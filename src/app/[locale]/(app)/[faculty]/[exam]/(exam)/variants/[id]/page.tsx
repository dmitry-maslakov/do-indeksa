import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { examAt, inExam } from "@/features/catalog/exams";
import { TestScreen } from "@/features/tests/runner/test-screen";
import { findSetCode, saveSet } from "@/features/variants/custom/sets";
import { variantMetadata } from "@/features/variants/variant-title";
import { getVariant, listedVariants } from "@/features/variants/variants";
import { redirect } from "@/i18n/navigation";

export const instant = false;

export function generateStaticParams() {
  return listedVariants.map((v) => ({ id: v.id }));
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
    const code =
      (await findSetCode(variant.taskIds)) ?? (await saveSet(variant.taskIds));
    redirect({ href: inExam(examId, `/v/${code}`), locale: await getLocale() });
  }
  return <TestScreen examId={examId} variant={variant} />;
}
