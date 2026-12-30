import "server-only";
import {
  allAdmissions,
  allExams,
  allFaculties,
  allTests,
  allTopics,
  allVariants,
} from "content-collections";
import { maxBy, pick, sortBy, union, uniq } from "es-toolkit";
import type { Locale } from "next-intl";
import { z } from "zod";
import { hourMs, minuteMs } from "@/lib/dates";
import type { TaskForm } from "./answer/forms";
import { type ExamContent, isOwn } from "./exam-content";
import { facultyNames, facultyOf } from "./faculties";
import type { PointsUnit } from "./penalty";
import { rankedOf, topicsOf } from "./places";
import { paperExam, pastPaper } from "./source";

type Exam = (typeof allExams)[number];

const tests = new Map(allTests.map((t) => [t.id, t]));

const buildExam = (exam: Exam) => {
  const placeTopics = topicsOf(exam.positions);
  return {
    ...exam,
    test: exam.test ? tests.get(exam.test) : undefined,
    facultyShort: facultyOf(exam.faculty).short,
    placeTopics,
    rankedPlaces: rankedOf(exam.positions),
    topics: exam.topics ?? [],
    numberOf: (topic: string) => placeTopics.indexOf(topic) + 1 || null,
  };
};

const ordered = sortBy(allExams, ["order"]);
const exams = new Map(ordered.map((e) => [e.id, buildExam(e)]));
const openExams = ordered.filter((e) => e.open);

export function examOf(id: string) {
  const exam = exams.get(id);
  if (!exam) throw new Error(`exam ${id} is missing`);
  return exam;
}

export function examOfPaper(source: string) {
  const paper = pastPaper(source);
  return paper && paperExam(paper, [...exams.values()]);
}

export const openExamIds = openExams.map((e) => e.id);

const openByPath = new Map(openExams.map((e) => [e.path, e.id]));

export const openExamParams = openExams.map((e) => ({
  faculty: e.faculty,
  exam: e.segment,
}));

export const examByPath = (path: string) => openByPath.get(path);

interface ExamParams {
  faculty: string;
  exam: string;
}

export const examByParams = ({ faculty, exam }: ExamParams) =>
  examByPath(`/${faculty}/${exam}`);

const openPathOf = new Map(openExams.map((e) => [e.id, e.path]));

export const openExamPath = (id: string) => openPathOf.get(id);

export const examPathSchema = z.string().transform((path, context) => {
  const id = examByPath(path);
  if (id) return id;
  context.addIssue({ code: "custom" });
  return z.NEVER;
});

export const inExam = (examId: string, href: string) =>
  `${examOf(examId).path}${href === "/" ? "" : href}`;

export function firstOpenExam() {
  const exam = openExams[0];
  if (!exam) throw new Error("no exam is open");
  return exam.id;
}

export const bankTopicsOf = (examId: string) =>
  union(
    examOf(examId).topics,
    allTopics.map((t) => t.id),
  );

export const canonicalExam = (content: ExamContent) =>
  openExamIds.find((id) => isOwn(examOf(id), content));

export const canonicalHref = (content: ExamContent, href: string) =>
  inExam(canonicalExam(content) ?? firstOpenExam(), href);

export const facultyExams = (faculty: string) =>
  ordered.filter((e) => e.faculty === faculty);

export function examLabel(
  { name, label }: Pick<Exam, "name" | "label">,
  locale: Locale,
) {
  const labels: Partial<Record<Locale, string>> = label ?? {};
  return labels[locale] ?? name;
}

type NamedExam = Pick<Exam, "title" | "name" | "label">;

const isCoded = ({ title, name }: Pick<Exam, "title" | "name">) =>
  title !== name;

export const examCode = (exam: Pick<Exam, "title" | "name">) =>
  isCoded(exam) ? exam.title : "none";

const examTitle = (exam: NamedExam, locale: Locale) =>
  isCoded(exam) ? exam.title : examLabel(exam, locale);

export const examHeading = (exam: NamedExam, locale: Locale) =>
  isCoded(exam)
    ? `${exam.title} · ${examLabel(exam, locale)}`
    : examLabel(exam, locale);

export const examNames = (id: string, locale: Locale) => {
  const exam = examOf(id);
  return {
    ...facultyNames(exam.faculty, locale),
    exam: examCode(exam),
    title: examTitle(exam, locale),
  };
};

const [onlyFaculty, ...otherFaculties] = uniq(openExams.map((e) => e.faculty));

export const siteNames = (locale: Locale) =>
  onlyFaculty && otherFaculties.length === 0
    ? facultyNames(onlyFaculty, locale)
    : { faculty: "none", city: "", inCity: "" };

export const examHours = ({ minutes }: Pick<Exam, "minutes">) =>
  ((minutes ?? 0) * minuteMs) / hourMs;

export const aboutPaths = openExams.filter((e) => e.about).map((e) => e.path);

export const maxPlaces = Math.max(...allExams.map((e) => e.positions.length));

export function aboutExam(id: string) {
  const exam = examOf(id);
  const { about, test } = exam;
  return about && test && { ...exam, about, test };
}

export type AboutExam = NonNullable<ReturnType<typeof aboutExam>>;

export const examSubject = (id: string) => examOf(id).test?.subject;

export const testForm = (examId: string): TaskForm =>
  examOf(examId).test?.answers ?? "written";

export const testPenalty = (examId: string) => examOf(examId).test?.penalty;

export function pointsUnit(examId: string): PointsUnit {
  const { faculty } = examOf(examId);
  const newest = maxBy(
    allAdmissions.filter((a) => a.faculty === faculty),
    (a) => a.year,
  );
  return newest?.scoring.exam.factor ? "test" : "admission";
}

export const officialPapers = (id: string) =>
  allVariants
    .filter((v) => v.kind === "official" && v.test === examOf(id).test?.id)
    .map((v) => v.taskIds);

export const examDates = (id: string) =>
  allAdmissions
    .flatMap((a) => a.schedule?.exams[id] ?? [])
    .map((sitting) => Date.parse(sitting.date));

export const listedExams = (locale: Locale) =>
  sortBy(allFaculties, ["order"])
    .map((faculty) => ({
      ...pick(faculty, ["id", "short"]),
      city: facultyNames(faculty.id, locale).city,
      exams: facultyExams(faculty.id)
        .filter((e) => e.open || e.planned)
        .map((e) => ({
          ...pick(e, ["id", "path", "tone", "planned"]),
          title: examTitle(e, locale),
          code: examCode(e),
          subject: examSubject(e.id) ?? "",
          name: examLabel(e, locale),
          about: e.about !== undefined,
        })),
    }))
    .filter((group) => group.exams.length > 0);

export const examGroups = (locale: Locale) =>
  listedExams(locale)
    .map((group) => ({
      ...group,
      exams: group.exams.filter((e) => !e.planned),
    }))
    .filter((group) => group.exams.length > 0);

export type ExamGroup = ReturnType<typeof examGroups>[number];
