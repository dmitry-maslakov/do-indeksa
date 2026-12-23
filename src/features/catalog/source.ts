import { compact, minBy } from "es-toolkit";

export const ownSource = "Do indeksa";

export interface ExamSource {
  faculty: string;
  year: number;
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
  const [, faculty, title, year, position] =
    /^(\S+)(?: (.+))? prijemni (\d{4}), zadatak (\d+)$/.exec(source) ?? [];
  return faculty
    ? { faculty, title, year: Number(year), position: Number(position) }
    : null;
}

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
      year: paper.year,
      position: paper.position,
    }
  );
}
