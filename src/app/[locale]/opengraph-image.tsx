import type { Locale } from "next-intl";
import { siteWords } from "@/features/catalog/exam-words";
import { routing } from "@/i18n/routing";
import { previewImage, previewSize } from "./_components/preview-image";

export const size = previewSize;

export const contentType = "image/png";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function Image({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;
  return previewImage(locale, await siteWords(locale));
}
