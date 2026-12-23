import { cn } from "cn";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  currentAdmission,
  latestResults,
  maxPoints,
} from "@/features/admission/admissions";
import { FilterGroup } from "@/features/admission/program-search";
import type { programGroups } from "@/features/admission/programs";
import { examWords } from "@/features/catalog/exam-words";
import { examHeading, examHours } from "@/features/catalog/exams";
import { facultyOf } from "@/features/catalog/faculties";
import { getFacts } from "@/i18n/facts";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { intentOf } from "@/lib/analytics-browser";
import { ProgramRow } from "./program-row";

export type Group = ReturnType<typeof programGroups>[number] & {
  keys: string[];
};

const headMargin = "scroll-mt-13 lg:scroll-mt-20";

async function ExamHead({ exam }: { exam: Group["exam"] }) {
  const t = await getTranslations("Faculty");
  const words = await examWords(exam.id, await getLocale());
  const { open } = exam;
  const Heading = open ? "h2" : "h3";
  const hours = examHours(exam);
  const { factor } = currentAdmission(exam.faculty).scoring.exam;
  const unit = factor ? "test" : "admission";
  const composition =
    exam.positions.length > 0
      ? t("composition", {
          tasks: exam.positions.length,
          hours,
          points: String(exam.points),
          unit,
        })
      : exam.minutes
        ? t("summaryTimed", {
            summary: exam.summary ?? "",
            hours,
            points: String(exam.points),
            unit,
          })
        : exam.summary;

  return (
    <div
      className={cn(
        "grid pt-4 pb-2.5",
        open ? "lg:pt-7 lg:pb-4" : "border-b lg:pt-6 lg:pb-3.5",
      )}
    >
      <Heading
        id={`h-${exam.segment}`}
        title={exam.officialName}
        className={cn(
          "tracking-normal",
          open ? "font-semibold text-lg" : "font-medium text-base",
        )}
      >
        {examHeading(exam, routing.defaultLocale)}
      </Heading>
      <p className="max-w-[56ch] text-balance text-[13px] text-muted-foreground">
        {composition}
      </p>
      {open && (
        <div className="mt-3 flex items-center gap-x-6">
          <Button
            variant="lime"
            nativeButton={false}
            render={
              <Link
                exam={exam.path}
                href="/"
                data-intent={intentOf({ via: "faculty" })}
              />
            }
            className="px-4.5"
          >
            {t("practice", words)}
          </Button>
          {exam.about && (
            <Link
              exam={exam.path}
              href="/about"
              data-intent={intentOf({ via: "faculty_about" })}
              className="-my-1 py-1 font-medium text-[15px] text-data underline-offset-3 hover:underline"
            >
              {t("aboutExam", words)}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

export async function ExamGroup({
  faculty: id,
  group,
  lead,
}: {
  faculty: string;
  group: Group;
  lead?: ReactNode;
}) {
  const { exam, programs, keys } = group;
  if (programs.length === 0)
    return (
      <FilterGroup keys={keys}>
        <section
          id={exam.segment}
          aria-labelledby={`h-${exam.segment}`}
          className={headMargin}
        >
          <ExamHead exam={exam} />
        </section>
      </FilterGroup>
    );
  const [t, facts, words] = await Promise.all([
    getTranslations("Faculty"),
    getFacts(),
    examWords(exam.id, await getLocale()),
  ]);
  const { short } = facultyOf(id);
  const current = currentAdmission(id);
  const results = latestResults(id);
  const year = results ? facts.schoolYear(results.year) : "";
  const max = String(maxPoints(current));
  const head = <ExamHead exam={exam} />;

  return (
    <>
      {exam.open && <FilterGroup keys={keys}>{head}</FilterGroup>}
      {lead}
      <FilterGroup keys={keys}>
        <section
          id={exam.segment}
          aria-labelledby={`h-${exam.segment}`}
          className={exam.open ? "scroll-mt-46 lg:scroll-mt-56" : headMargin}
        >
          {!exam.open && head}
          <table className="block w-full">
            <caption className="sr-only">
              {t("caption", {
                ...words,
                places: facts.schoolYear(current.year),
                results: results ? "yes" : "no",
                year,
              })}
            </caption>
            <thead className="sr-only">
              <tr>
                <th scope="col">{t("colProgram")}</th>
                <th scope="col">
                  {t("thPlaces", { year: facts.schoolYear(current.year) })}
                </th>
                <th scope="col">
                  {t("thTuition", { year: facts.schoolYear(current.year) })}
                </th>
                <th scope="col">{t("thCutoffs", { year, max })}</th>
              </tr>
            </thead>
            <tbody className="block">
              {programs.map((program, i) => (
                <ProgramRow
                  key={program.slug}
                  faculty={id}
                  short={short}
                  searchKey={keys[i] ?? ""}
                  rank={i + 1}
                  program={program}
                  places={current.programs[program.slug]}
                  cutoff={results?.programs[program.slug]?.cutoff}
                />
              ))}
            </tbody>
          </table>
        </section>
      </FilterGroup>
    </>
  );
}
