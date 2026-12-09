import { getLocale, getTranslations } from "next-intl/server";
import { ExternalLink } from "@/components/external-link";
import { bankHref } from "@/features/bank/params";
import { examOf, examRecord } from "@/features/catalog/exams";
import { facultyOf } from "@/features/catalog/faculties";
import { topicName } from "@/features/catalog/topics";
import { layoutSince, topicsSeen } from "@/features/variants/exam-layout";
import { examPapers } from "@/features/variants/variants";
import { Link } from "@/i18n/navigation";
import { intentOf } from "@/lib/analytics-browser";
import {
  AboutSection,
  listClass,
  nameClass,
  noteClass,
  nowrap,
  quietLink,
  type Years,
} from "./about-section";
import { PlaceList } from "./place-list";

async function TopicList({ topics }: { topics: string[] }) {
  const locale = await getLocale();

  return (
    <ul className={listClass}>
      {topics.map((topic, i) => (
        <li key={topic}>
          <Link
            href={bankHref({ topic })}
            data-intent={intentOf({ via: "about_topics", rank: i + 1 })}
            className="group flex min-h-11 items-start py-3.5"
          >
            <span className={nameClass}>{topicName(topic, locale)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export async function TopicsSection({
  examId,
  years,
}: {
  examId: string;
  years?: Years;
}) {
  const t = await getTranslations("ExamAbout");
  const exam = examRecord(examId);
  const { short } = facultyOf(exam.faculty);
  const papers = examPapers(examId);
  const { placeTopics, topics } = examOf(examId);
  const placed = placeTopics.length > 0;
  const syllabus = exam.about?.syllabus;

  return (
    <AboutSection
      id="teme"
      title={placed ? t("topicsTitle") : t("tocTopics")}
      caption={
        placed &&
        years &&
        t.rich("topicsCaption", {
          from: String(layoutSince(papers, placeTopics) ?? years.last),
          to: String(years.last),
          latest: String(years.last),
          short,
          nowrap,
        })
      }
    >
      {placed ? <PlaceList examId={examId} /> : <TopicList topics={topics} />}
      <p className={noteClass}>
        {years
          ? t.rich("areas", {
              syllabus: syllabus ? "yes" : "no",
              short,
              areas: syllabus?.areas ?? 0,
              from: String(years.first),
              to: String(years.last),
              topics: topicsSeen(papers),
              nowrap,
            })
          : syllabus && t("syllabus", { short, areas: syllabus.areas })}
        {syllabus && (
          <>
            {" "}
            <ExternalLink href={syllabus.url} className={quietLink}>
              {t("documentTitle", { title: syllabus.title, short })}
            </ExternalLink>
          </>
        )}
      </p>
    </AboutSection>
  );
}
