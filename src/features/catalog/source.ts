import { compact, minBy, pick } from "es-toolkit";

export const ownSource = "Do indeksa";

export interface PaperRound {
  year: number;
  sitting?: number;
  mock?: number;
}

export interface ExamSource extends PaperRound {
  faculty: string;
  position: number;
}

interface PastPaper extends ExamSource {
  title?: string;
}

export interface PaperExam {
  id: string;
  facultyShort: string;
  title: string;
  order: number;
}

export function pastPaper(source: string): PastPaper | null {
  const [, faculty, title, year, sitting, mock, position] =
    /^(\S+)(?: (.+))? prijemni (\d{4})(?:, (?:([2-9])\. rok|([1-9])\. probni))?, zadatak (\d+)$/.exec(
      source,
    ) ?? [];
  return faculty
    ? {
        faculty,
        title,
        year: Number(year),
        sitting: sitting ? Number(sitting) : undefined,
        mock: mock ? Number(mock) : undefined,
        position: Number(position),
      }
    : null;
}

export const isMainPaper = ({ sitting, mock }: PaperRound) =>
  sitting === undefined && mock === undefined;

export const samePaper = (a: PaperRound, b: PaperRound) =>
  a.year === b.year && a.sitting === b.sitting && a.mock === b.mock;

export const paperFacts = ({ year, sitting = 0, mock = 0 }: PaperRound) => ({
  year: String(year),
  sitting,
  mock,
});

export function paperExam<T extends PaperExam>(
  { faculty, title }: PastPaper,
  exams: T[],
) {
  const own = exams.filter((e) => e.facultyShort === faculty);
  return title === undefined
    ? minBy(own, (e) => e.order)
    : own.find((e) => e.title === title);
}

export function examSource(source: string): ExamSource | null {
  const paper = pastPaper(source);
  return (
    paper && {
      faculty: compact([paper.faculty, paper.title]).join(" "),
      ...pick(paper, ["year", "sitting", "mock", "position"]),
    }
  );
}
