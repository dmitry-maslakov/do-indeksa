import "server-only";
import { allPrograms } from "content-collections";
import { lowerFirst } from "es-toolkit";
import { sharedSubjects } from "@/features/admission/content-rules";
import { examCode, examRecord, facultyExams } from "@/features/catalog/exams";

const collator = new Intl.Collator("sr-Latn");

const ordered = allPrograms.toSorted((a, b) =>
  collator.compare(a.name, b.name),
);

type ProgramRecord = (typeof ordered)[number];

export type Program = ProgramRecord &
  Required<Pick<ProgramRecord, "espb" | "degree" | "choice">> & {
    checked: string;
    links: Required<Pick<ProgramRecord["links"], "plan">>;
  };

const isChecked = (p: ProgramRecord): p is Program =>
  Boolean(p.checked && p.espb && p.degree && p.choice && p.links.plan);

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

export const checkedPrograms = ordered.filter(isChecked);

export const getProgram = (faculty: string, slug: string) =>
  checkedPrograms.find((p) => p.faculty === faculty && p.slug === slug);

export const neighbours = (program: Program) =>
  ordered
    .filter(
      (p) =>
        p.faculty === program.faculty &&
        p.exam === program.exam &&
        p.slug !== program.slug,
    )
    .map((p) => ({ ...p, linked: isChecked(p) }));

export const similarPrograms = (program: Program) =>
  program.similar.flatMap(({ program: slug, text }) => {
    const other = facultyPrograms(program.faculty).find((p) => p.slug === slug);
    if (!other) return [];
    return [
      {
        program: other,
        linked: isChecked(other),
        text,
        ...sharedSubjects(program.plan, other.plan),
      },
    ];
  });

export const moduleKindOf = (program: Program) =>
  program.modules.length > 0 ? program.moduleKind : "none";

export const otherExams = (program: ProgramRecord) =>
  program.otherExams
    .map(examRecord)
    .map((exam) =>
      examCode(exam) === "none" ? lowerFirst(exam.name) : exam.title,
    );

export const programExam = (program: Program) => examRecord(program.exam);
