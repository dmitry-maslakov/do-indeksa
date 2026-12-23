import { routing } from "@/i18n/routing";

export interface ExamStaticParams {
  params: { locale: string; faculty: string; exam: string };
}

export function prerendered<T>(locale: string, own: T[], all = own) {
  const pages = own.length > 0 ? own : all.slice(0, 1);
  return locale === routing.defaultLocale ? pages : pages.slice(0, 1);
}
