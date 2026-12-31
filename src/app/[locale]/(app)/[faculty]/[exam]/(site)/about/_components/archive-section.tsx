import { cn } from "cn";
import { getLocale, getTranslations } from "next-intl/server";
import { ExternalLink } from "@/components/external-link";
import { currentAdmission } from "@/features/admission/admissions";
import { examWords } from "@/features/catalog/exam-words";
import { type AboutExam, examHours } from "@/features/catalog/exams";
import { isMainPaper, paperFacts } from "@/features/catalog/source";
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
  exam,
  years,
}: {
  exam: AboutExam;
  years?: Years;
}) {
  const [t, facts, solve] = await Promise.all([
    getTranslations("ExamAbout"),
    getFacts(),
    getTranslations("Solve"),
  ]);
  const words = await examWords(exam.id, await getLocale());
  const { facultyShort: short } = exam;
  const papers = examPapers(exam.id);
  const tests = variantsOf(exam.id).curated.length;
  const admission = currentAdmission(exam.faculty);
  const [sitting] = admission.schedule?.exams[exam.id] ?? [];

  return (
    <AboutSection
      id="archive"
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
          const year = solve("paper", paperFacts(paper));
          return (
            <li
              key={paper.id}
              className="grid grid-cols-[auto_auto_1fr] items-center gap-x-6 py-0.5"
            >
              <Link
                href={`/variants/${paper.id}/solutions`}
                className="group flex min-h-11 items-center gap-6"
              >
                <span className="whitespace-nowrap font-medium tabular-nums">
                  {isMainPaper(paper) ? t("yearName", { year }) : year}
                </span>
                <span className={cn(actionClass, "group-hover:underline")}>
                  {t("solutions")}
                </span>
              </Link>
              <Link
                href={`/variants/${paper.id}`}
                aria-label={t("timedLabel", { year })}
                data-intent={intentOf({ via: "about_archive" })}
                className={actionClass}
              >
                {t("timed")}
              </Link>
              <PaperCaption
                paper={paper}
                latest={i === 0}
                different={differentLayout(paper, exam.placeTopics)}
                short={short}
              />
            </li>
          );
        })}
      </ul>
      <p className={years && noteClass}>
        {t.rich("papers", {
          link: () => (
            <ExternalLink href={exam.about.papers.url} className={quietLink}>
              {t("documentTitle", { title: exam.about.papers.title, short })}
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
              years &&
              !papers.some((p) => isMainPaper(p) && p.year === admission.year)
                ? "yes"
                : "no",
          })}`}
      </p>
    </AboutSection>
  );
}
