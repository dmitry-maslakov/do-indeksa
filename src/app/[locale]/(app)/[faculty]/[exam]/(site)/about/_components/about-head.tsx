import { cn } from "cn";
import { uniq } from "es-toolkit";
import { getLocale, getTranslations } from "next-intl/server";
import { PageTitle } from "@/components/page-title";
import { buttonVariants } from "@/components/ui/button";
import { SourceLine } from "@/features/admission/source-line";
import { examWords } from "@/features/catalog/exam-words";
import {
  type AboutExam,
  examHeading,
  examHours,
  pointsUnit,
} from "@/features/catalog/exams";
import { facultyOf } from "@/features/catalog/faculties";
import { amountOf, penaltyFacts } from "@/features/catalog/penalty";
import { Link } from "@/i18n/navigation";
import { actionClass, quietLink } from "./about-section";

export async function AboutHead({ exam }: { exam: AboutExam }) {
  const [t, count, meta, locale] = await Promise.all([
    getTranslations("ExamAbout"),
    getTranslations("Points"),
    getTranslations("Metadata"),
    getLocale(),
  ]);
  const faculty = facultyOf(exam.faculty);
  const words = await examWords(exam.id, locale);
  const { about, test } = exam;
  const { aids } = about;
  const points = uniq(exam.positions.map((p) => p.points));
  const measure = pointsUnit(exam.id);
  const unit = t("unit", { unit: measure });
  const amount = (x: number) => count("amount", amountOf(x, measure));
  const rules = [
    t("answers", {
      answers: test.answers,
      options: test.options ?? 0,
      penalty: test.penalty ? "yes" : "no",
    }),
    t("points", {
      same: points.length === 1 ? "yes" : "no",
      min: String(Math.min(...points)),
      max: String(Math.max(...points)),
      unit,
      grading: about.grading,
    }),
    test.penalty
      ? t("penalty", { ...penaltyFacts(test.penalty, amount), unit })
      : t("noPenalty"),
    t("aids", { aids: aids.length === 2 ? "both" : (aids[0] ?? "none") }),
  ].filter(Boolean);
  const toc = [
    ["topics", t("tocTopics")],
    ["archive", t("tocArchive")],
    ...(about.exemption ? [["exemption", t("tocExemption")]] : []),
    ["programs", t("tocPrograms")],
  ];

  return (
    <header>
      <nav aria-label={t("crumbs")} className="text-[13px] text-subtle">
        <ol className="flex flex-wrap gap-1 [&>li+li]:before:mr-1 [&>li+li]:before:content-['›']">
          <li>
            <Link
              exam={null}
              href="/"
              className="py-1 hover:text-muted-foreground hover:underline"
            >
              {meta("title")}
            </Link>
          </li>
          <li>
            <Link
              serbian
              href={`/${faculty.id}`}
              className="py-1 hover:text-muted-foreground hover:underline"
            >
              {faculty.short}
            </Link>
          </li>
          <li aria-current="page">{examHeading(exam, locale)}</li>
        </ol>
      </nav>
      <PageTitle size="lg" className="mt-2">
        {t("title", { ...words, short: faculty.short })}
      </PageTitle>
      <p className="mt-1 text-[15px] text-muted-foreground">
        {t("faculty", {
          name: faculty.name,
          cityLocative: faculty.cityLocative,
        })}
      </p>
      <p className="mt-4 whitespace-nowrap font-medium text-lg leading-6.5 tabular-nums lg:text-xl lg:leading-7">
        {t.rich("format", {
          tasks: exam.positions.length,
          hours: examHours(exam),
          points: String(exam.points),
          unit,
          dot: () => (
            <span aria-hidden className="px-1 text-subtle">
              ·
            </span>
          ),
        })}
      </p>
      <ul className="mt-3 max-w-read list-disc space-y-1 pl-5 marker:text-subtle">
        {rules.map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ul>
      <SourceLine
        faculty={faculty.id}
        refs={about.rulesSources}
        linkClassName={quietLink}
        className="mt-2"
      />
      <Link
        href="/"
        className={cn(
          buttonVariants({ variant: "lime" }),
          "mt-6 h-12 w-full text-base lg:w-auto",
        )}
      >
        {t("practice", words)}
      </Link>
      <nav aria-label={t("onPage")} className="mt-3">
        <ul className="flex flex-wrap gap-x-5">
          {toc.map(([id, label]) => (
            <li key={id}>
              <a href={`#${id}`} className={actionClass}>
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
