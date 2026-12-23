import type { Metadata } from "next";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { JsonLd } from "@/components/json-ld";
import { siteWords } from "@/features/catalog/exam-words";
import { examGroups, firstOpenExam } from "@/features/catalog/exams";
import { officialYears } from "@/features/variants/variants";
import { currentWeekly } from "@/features/variants/weekly";
import { alternates } from "@/i18n/alternates";
import { getPathname } from "@/i18n/navigation";
import { repoUrl, siteUrl } from "@/lib/site";
import { Landing } from "./_components/landing";

async function describe() {
  const [t, format, locale] = await Promise.all([
    getTranslations("Landing"),
    getFormatter(),
    getLocale(),
  ]);
  const { subject } = await siteWords(locale);
  const groups = examGroups(locale);
  const faculties = format.list(groups.map((g) => g.short));
  const idsOf = (group: (typeof groups)[number]) =>
    group.exams.map((e) => e.id);
  const withPapers = groups.filter((g) => officialYears(...idsOf(g)));
  const years = officialYears(...groups.flatMap(idsOf));
  return {
    title: t("metaTitle", {
      subject,
      count: String(groups.length),
      faculties,
    }),
    description:
      years &&
      t("metaDescription", {
        subject,
        faculties,
        years: t("years", {
          faculties:
            withPapers.length < groups.length
              ? format.list(withPapers.map((g) => g.short))
              : "all",
          first: String(years.first),
          last: String(years.last),
        }),
      }),
  };
}

export async function generateMetadata(): Promise<Metadata> {
  const [{ title, description }, locale] = await Promise.all([
    describe(),
    getLocale(),
  ]);
  return {
    title: { absolute: title },
    description,
    alternates: alternates("/", locale),
  };
}

export default async function LandingPage() {
  const sample = firstOpenExam();
  const [weekly, meta, locale, { description }] = await Promise.all([
    currentWeekly(sample),
    getTranslations("Metadata"),
    getLocale(),
    describe(),
  ]);

  return (
    <>
      <Landing sample={sample} weekly={weekly} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebSite",
              name: meta("title"),
              url: new URL(getPathname({ href: "/", locale }), siteUrl).href,
              inLanguage: locale,
              description,
            },
            {
              "@type": "EducationalOrganization",
              name: meta("title"),
              url: siteUrl.href,
              description,
              areaServed: "RS",
              sameAs: [repoUrl],
            },
          ],
        }}
      />
    </>
  );
}
