import { omit } from "es-toolkit";
import type { Metadata, Viewport } from "next";
import { Golos_Text } from "next/font/google";
import { notFound } from "next/navigation";
import { hasLocale, type Messages, NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { siteWords } from "@/features/catalog/exam-words";
import { routing } from "@/i18n/routing";
import { siteUrl } from "@/lib/site";
import { PageAnalytics } from "./_components/page-analytics";
import "../globals.css";

const golos = Golos_Text({
  subsets: ["latin", "latin-ext"],
  variable: "--font-sans",
});

const serverNamespaces = [
  "ExamAbout",
  "Facts",
  "Faculty",
  "Landing",
  "Program",
  "Terms",
] satisfies (keyof Messages)[];

export const viewport: Viewport = { viewportFit: "cover" };

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata");
  return {
    title: { default: t("title"), template: `%s · ${t("title")}` },
    description: t("description", await siteWords(await getLocale())),
    metadataBase: siteUrl,
    openGraph: { type: "website", siteName: t("title") },
    twitter: { card: "summary_large_image" },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  return (
    <html
      lang={locale}
      className={golos.variable}
      data-scroll-behavior="smooth"
    >
      <body className="overflow-x-clip">
        <NextIntlClientProvider
          messages={omit(await getMessages(), serverNamespaces)}
        >
          {children}
        </NextIntlClientProvider>
        <Suspense>
          <PageAnalytics />
        </Suspense>
      </body>
    </html>
  );
}
