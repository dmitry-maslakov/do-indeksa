import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { canonicalHref } from "@/features/catalog/exams";
import { topicName } from "@/features/catalog/topics";
import { getTheory, methodsOf, theories } from "@/features/theory/theory";
import { InlineMarkdown } from "@/features/theory/theory-markdown";
import { untranslated } from "@/i18n/alternates";
import { Link } from "@/i18n/navigation";
import { type ExamStaticParams, prerendered } from "@/lib/prerender";
import { examAt } from "../../../../_components/exam-at";
import { TopicHero } from "../_components/hero";
import { BackBar, PhoneTabs } from "../_components/phone-nav";
import { TheoryArticle } from "../_components/theory-article";

export function generateStaticParams({ params }: ExamStaticParams) {
  const examId = examAt(params);
  const own = theories.filter((t) => getTheory(examId, t.topic));
  return prerendered(params.locale, own, theories).map((t) => ({
    topic: t.topic,
  }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/[faculty]/[exam]/theory/[topic]/methods">): Promise<Metadata> {
  const { topic, ...exam } = await params;
  const examId = examAt(exam);
  const theory = getTheory(examId, topic);
  if (!theory) return {};
  const [meta, locale] = await Promise.all([
    getTranslations("Metadata"),
    getLocale(),
  ]);
  const name = topicName(topic, locale);
  return {
    title: meta("theoryMethods", { topic: name }),
    description: meta("theoryMethodsDescription", {
      topic: name,
      methods: methodsOf(examId, topic)
        .map((m) => m.plainName)
        .join(", "),
    }),
    ...untranslated(canonicalHref(theory, `/theory/${topic}/methods`), locale),
  };
}

export default async function MethodsPage({
  params,
}: PageProps<"/[locale]/[faculty]/[exam]/theory/[topic]/methods">) {
  const { topic, ...exam } = await params;
  const examId = examAt(exam);
  if (!getTheory(examId, topic)) notFound();
  const t = await getTranslations("Theory");
  const methods = methodsOf(examId, topic);

  return (
    <>
      <BackBar href="/theory" label={t("title")} />
      <TheoryArticle
        topic={topic}
        page="methods"
        className="flex flex-col gap-5.5 md:gap-10"
      >
        <TopicHero examId={examId} topic={topic} />
        <PhoneTabs topic={topic} methods={methods.length} active="methods" />
        <ul className="flex flex-col gap-2">
          {methods.map((m) => (
            <li key={m.slug}>
              <Link
                href={`/theory/${topic}/methods/${m.slug}`}
                className="flex flex-col gap-1 rounded-2xl bg-muted p-3.5 hover:bg-untouched"
              >
                <span className="font-semibold">
                  <InlineMarkdown source={m.name} />
                </span>
                <span className="text-muted-foreground text-sm">
                  {t.rich("whenShort", {
                    hint: () => <InlineMarkdown source={m.when} />,
                  })}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </TheoryArticle>
    </>
  );
}
