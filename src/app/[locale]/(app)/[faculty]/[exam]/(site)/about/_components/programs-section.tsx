import { cn } from "cn";
import { getLocale, getTranslations } from "next-intl/server";
import {
  currentAdmission,
  latestResults,
  scoringFacts,
} from "@/features/admission/admissions";
import { programsWith } from "@/features/admission/programs";
import { SourceLine } from "@/features/admission/source-line";
import { examWords } from "@/features/catalog/exam-words";
import { examOf } from "@/features/catalog/exams";
import { facultyOf } from "@/features/catalog/faculties";
import { getFacts } from "@/i18n/facts";
import { Link } from "@/i18n/navigation";
import {
  AboutSection,
  actionClass,
  linkClass,
  listClass,
  noteClass,
  quietLink,
  rowClass,
} from "./about-section";

export async function ProgramsSection({ examId }: { examId: string }) {
  const [t, facts] = await Promise.all([
    getTranslations("ExamAbout"),
    getFacts(),
  ]);
  const exam = examOf(examId);
  const words = await examWords(examId, await getLocale());
  const faculty = facultyOf(exam.faculty);
  const programs = programsWith(examId);
  const admission = currentAdmission(faculty.id);
  const { year, scoring } = admission;
  const shown = latestResults(faculty.id) ? "results" : "places";
  const pages = programs.some((p) => p.checked) ? shown : "none";

  return (
    <AboutSection
      id="programs"
      title={t("programsTitle", words)}
      caption={t("programsCaption", {
        ...words,
        count: programs.length,
        schoolYear: facts.schoolYear(year),
        pages,
      })}
    >
      <ul className={listClass}>
        {programs.map((program) => (
          <li key={program.slug}>
            {program.checked ? (
              <Link
                serbian
                href={`/${faculty.id}/programs/${program.slug}`}
                className={cn(rowClass, linkClass)}
              >
                {program.name}
              </Link>
            ) : (
              <p className={rowClass}>{program.name}</p>
            )}
          </li>
        ))}
      </ul>
      <div className={noteClass}>
        <p className="inline">
          {t("scoring", scoringFacts(admission, facts.count))}
        </p>{" "}
        <SourceLine
          faculty={faculty.id}
          refs={[{ cycle: year, section: scoring.section }]}
          linkClassName={quietLink}
          className="inline"
        />
      </div>
      <p className="mt-1 flex flex-col items-start lg:flex-row lg:items-center">
        <Link serbian href={`/${faculty.id}#scoring`} className={actionClass}>
          {t("scoringLink")}
        </Link>
        <span aria-hidden className="hidden px-2 text-subtle lg:inline">
          ·
        </span>
        <Link
          serbian
          href={`/${faculty.id}#${exam.segment}`}
          className={actionClass}
        >
          {t("allPrograms", { short: faculty.short })}
        </Link>
      </p>
    </AboutSection>
  );
}
