import "server-only";
import { allPrograms, type Program } from "content-collections";
import { lowerFirst } from "es-toolkit";
import { sharedSubjects } from "@/features/admission/shared-subjects";
import { examCode, examOf, facultyExams } from "@/features/catalog/exams";

const collator = new Intl.Collator("sr-Latn");

const ordered = allPrograms.toSorted((a, b) =>
  collator.compare(a.name, b.name),
);

export type CheckedProgram = Program &
  Required<Pick<Program, "espb" | "degree" | "choice">> & {
    checked: string;
    links: Required<Pick<Program["links"], "plan">>;
  };

export const facultyPrograms = (faculty: string) =>
  ordered.filter((p) => p.faculty === faculty);

export const programsWith = (examId: string) =>
  ordered.filter((p) => p.exam === examId || p.otherExams.includes(examId));

export const programGroups = (faculty: string) =>
  facultyExams(faculty)
    .map((exam) => {
      const accepting = programsWith(exam.id);
      const programs = accepting.filter((p) => p.exam === exam.id);
      return { exam, programs, accepting };
    })
    .filter(
      ({ exam, programs, accepting }) =>
        programs.length > 0 || (exam.open && accepting.length > 0),
    );

export const checkedPrograms = ordered.filter(
  (p): p is CheckedProgram => p.checked !== undefined,
);

export const getProgram = (faculty: string, slug: string) =>
  checkedPrograms.find((p) => p.faculty === faculty && p.slug === slug);

export const neighbours = (program: CheckedProgram) =>
  ordered.filter(
    (p) =>
      p.faculty === program.faculty &&
      p.exam === program.exam &&
      p.slug !== program.slug,
  );

export const similarPrograms = (program: CheckedProgram) =>
  program.similar.flatMap(({ program: slug, text }) => {
    const other = facultyPrograms(program.faculty).find((p) => p.slug === slug);
    if (!other) return [];
    return [
      {
        program: other,
        text,
        ...sharedSubjects(program.plan, other.plan),
      },
    ];
  });

export const moduleKindOf = (program: CheckedProgram) =>
  program.modules.length > 0 ? program.moduleKind : "none";

export const otherExams = (program: Program) =>
  program.otherExams
    .map(examOf)
    .map((exam) =>
      examCode(exam) === "none" ? lowerFirst(exam.name) : exam.title,
    );
