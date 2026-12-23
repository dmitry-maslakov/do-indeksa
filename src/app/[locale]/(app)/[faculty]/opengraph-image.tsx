import { notFound } from "next/navigation";
import type { Locale } from "next-intl";
import { subjectWords } from "@/features/catalog/exam-words";
import { facultyExams } from "@/features/catalog/exams";
import { faculties, getFaculty } from "@/features/catalog/faculties";
import { routing } from "@/i18n/routing";
import { previewImage, previewSize } from "../../_components/preview-image";

export const size = previewSize;

export const contentType = "image/png";

export function generateStaticParams() {
  return routing.locales.flatMap((locale) =>
    faculties.map((f) => ({ locale, faculty: f.id })),
  );
}

export default async function Image({
  params,
}: {
  params: Promise<{ locale: Locale; faculty: string }>;
}) {
  const { locale, faculty } = await params;
  const { short } = getFaculty(faculty) ?? notFound();
  const open = facultyExams(faculty).filter((e) => e.open);
  const subject = await subjectWords(
    open.map((e) => e.id),
    locale,
  );
  return previewImage(locale, { faculty: short, subject });
}
