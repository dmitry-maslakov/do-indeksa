import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { inExam } from "@/features/catalog/exams";
import { TestScreen } from "@/features/tests/runner/test-screen";
import { composeModes } from "@/features/variants/custom/compose";
import { findSet } from "@/features/variants/custom/sets";
import { setId } from "@/features/variants/variant-id";
import { variantMetadata } from "@/features/variants/variant-title";
import { getVariant } from "@/features/variants/variants";
import { redirect } from "@/i18n/navigation";
import { examAt } from "../../../_components/exam-at";

export const instant = false;

async function load(examId: string, code: string) {
  const set = await findSet(code);
  const variant = set && getVariant(examId, setId(set.taskIds));
  return variant && { code: set.code, variant };
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/[faculty]/[exam]/v/[code]">) {
  const { code, ...exam } = await params;
  const examId = examAt(exam);
  const set = await load(examId, code);
  return {
    ...(set && (await variantMetadata(examId, set.variant))),
    robots: { index: false },
  };
}

export default async function SetPage({
  params,
  searchParams,
}: PageProps<"/[locale]/[faculty]/[exam]/v/[code]">) {
  const { code, ...exam } = await params;
  const examId = examAt(exam);
  const set = await load(examId, code);
  if (!set) notFound();
  const { fallback } = await searchParams;
  const mode = composeModes.find((m) => m === fallback);
  if (set.code !== code) {
    redirect({
      href: inExam(
        examId,
        mode ? `/v/${set.code}?fallback=${mode}` : `/v/${set.code}`,
      ),
      locale: await getLocale(),
    });
  }
  return (
    <TestScreen
      examId={examId}
      variant={set.variant}
      code={set.code}
      fallback={mode}
    />
  );
}
