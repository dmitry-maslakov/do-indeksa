import { cn } from "cn";
import { getLocale, getTranslations } from "next-intl/server";
import { ExternalLink } from "@/components/external-link";
import { bankHref } from "@/features/bank/params";
import type { AboutExam } from "@/features/catalog/exams";
import { topicName } from "@/features/catalog/topics";
import { layoutSince, topicsSeen } from "@/features/variants/exam-layout";
import { examPapers } from "@/features/variants/variants";
import { Link } from "@/i18n/navigation";
import {
  AboutSection,
  linkClass,
  listClass,
  noteClass,
  nowrap,
  quietLink,
  rowClass,
  type Years,
} from "./about-section";
import { PlaceList } from "./place-list";

async function TopicList({ topics }: { topics: string[] }) {
  const locale = await getLocale();

  return (
    <ul className={listClass}>
      {topics.map((topic) => (
        <li key={topic}>
          <Link href={bankHref({ topic })} className={cn(rowClass, linkClass)}>
            {topicName(topic, locale)}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export async function TopicsSection({
  exam,
  years,
}: {
  exam: AboutExam;
  years?: Years;
}) {
  const t = await getTranslations("ExamAbout");
  const { placeTopics, topics, facultyShort: short } = exam;
  const { syllabus } = exam.about;
  const papers = examPapers(exam.id);
  const placed = placeTopics.length > 0;

  return (
    <AboutSection
      id="topics"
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
      {placed ? <PlaceList examId={exam.id} /> : <TopicList topics={topics} />}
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
