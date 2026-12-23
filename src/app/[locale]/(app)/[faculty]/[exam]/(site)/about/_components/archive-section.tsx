import { cn } from "cn";
import { getLocale, getTranslations } from "next-intl/server";
import { ExternalLink } from "@/components/external-link";
import { currentAdmission } from "@/features/admission/admissions";
import { examWords } from "@/features/catalog/exam-words";
import { examHours, examOf, examRecord } from "@/features/catalog/exams";
import { facultyOf } from "@/features/catalog/faculties";
import { differentLayout } from "@/features/variants/exam-layout";
import { examPapers, variantsOf } from "@/features/variants/variants";
import { getFacts } from "@/i18n/facts";
import { Link } from "@/i18n/navigation";
import { intentOf } from "@/lib/analytics-browser";
import {
  AboutSection,
  actionClass,
  linkClass,
  listClass,
  noteClass,
  nowrap,
  quietLink,
  type Years,
} from "./about-section";

type Paper = ReturnType<typeof examPapers>[number];

async function PaperCaption({
  paper,
  latest,
  different,
  short,
}: {
  paper: Paper;
  latest: boolean;
  different: boolean;
  short: string;
}) {
  const [t, facts] = await Promise.all([
    getTranslations("ExamAbout"),
    getFacts(),
  ]);
  const parts = [
    latest && paper.held && t("held", { date: facts.date(paper.held) }),
    latest && paper.original && (
      <ExternalLink key="original" href={paper.original} className={quietLink}>
        {t("original", { short })}
      </ExternalLink>
    ),
    different && t("differentLayout"),
  ].filter(Boolean);
  if (parts.length === 0) return null;

  return (
    <p className="col-span-full -mt-2.5 pb-1.5 text-[13px] text-subtle [&_a]:text-muted-foreground">
      {parts.flatMap((part, i) => (i > 0 ? [" · ", part] : [part]))}
    </p>
  );
}

export async function ArchiveSection({
  examId,
  years,
}: {
  examId: string;
  years?: Years;
}) {
  const [t, facts] = await Promise.all([
    getTranslations("ExamAbout"),
    getFacts(),
  ]);
  const exam = examRecord(examId);
  const words = await examWords(examId, await getLocale());
  const { short } = facultyOf(exam.faculty);
  const papers = examPapers(examId);
  const tests = variantsOf(examId).curated.length;
  const { placeTopics } = examOf(examId);
  const admission = currentAdmission(exam.faculty);
  const [sitting] = admission.schedule?.exams[examId] ?? [];
  const papersLink = exam.about?.papers;

  return (
    <AboutSection
      id="arhiva"
      title={t("archiveTitle")}
      caption={
        years &&
        t.rich("archiveCaption", {
          papers: papers.length,
          from: String(years.last),
          to: String(years.first),
          hours: examHours(exam),
          short,
          nowrap,
        })
      }
    >
      <ul className={cn(listClass, "empty:hidden sm:max-w-88")}>
        {papers.map((paper, i) => {
          const year = String(paper.year);
          return (
            <li
              key={paper.id}
              className="grid grid-cols-[auto_auto_1fr] items-center gap-x-6 py-0.5"
            >
              <Link
                href={`/variants/${paper.id}/solutions`}
                data-intent={intentOf({ via: "about_archive", rank: i + 1 })}
                className="group flex min-h-11 items-center gap-6"
              >
                <span className="whitespace-nowrap font-medium tabular-nums">
                  {t("yearName", { year })}
                </span>
                <span className={cn(actionClass, "group-hover:underline")}>
                  {t("solutions")}
                </span>
              </Link>
              <Link
                href={`/variants/${paper.id}`}
                aria-label={t("timedLabel", { year })}
                data-intent={intentOf({ via: "about_archive", rank: i + 1 })}
                className={actionClass}
              >
                {t("timed")}
              </Link>
              <PaperCaption
                paper={paper}
                latest={i === 0}
                different={differentLayout(paper, placeTopics)}
                short={short}
              />
            </li>
          );
        })}
      </ul>
      <p className={years && noteClass}>
        {papersLink &&
          t.rich("papers", {
            link: () => (
              <ExternalLink href={papersLink.url} className={quietLink}>
                {t("documentTitle", { title: papersLink.title, short })}
              </ExternalLink>
            ),
          })}{" "}
        {!years &&
          tests > 0 &&
          t.rich("ownTests", {
            count: tests,
            short,
            link: (chunks) => (
              <Link
                href="/variants"
                className={cn("whitespace-nowrap font-medium", linkClass)}
              >
                {chunks}
              </Link>
            ),
          })}
        {sitting &&
          ` ${t("sitting", {
            ...words,
            year: String(admission.year),
            day: facts.day(sitting.date),
            from: facts.clock(sitting.from),
            to: sitting.to ? facts.clock(sitting.to) : "",
            closed: sitting.to ? "yes" : "no",
            schoolYear: facts.schoolYear(admission.year),
            missing:
              years && papers.every((p) => p.year !== admission.year)
                ? "yes"
                : "no",
          })}`}
      </p>
    </AboutSection>
  );
}
