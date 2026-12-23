import "server-only";
import {
  allAdmissions,
  allExams,
  allTests,
  allTopics,
  allVariants,
} from "content-collections";
import { maxBy, pick, sortBy, union, uniq } from "es-toolkit";
import { notFound } from "next/navigation";
import type { Locale } from "next-intl";
import { z } from "zod";
import { hourMs, minuteMs } from "@/lib/dates";
import { type ExamContent, isOwn } from "./exam-content";
import { faculties, facultyNames, facultyOf } from "./faculties";
import type { AnswerForm } from "./forms";
import type { PointsUnit } from "./penalty";
import { rankedOf, topicsOf } from "./places";
import { paperExam, pastPaper } from "./source";

const withBankTopics = (topics: string[]) =>
  union(
    topics,
    allTopics.map((t) => t.id),
  );

const buildExam = ({
  id,
  path,
  faculty,
  title,
  order,
  positions,
  topics = withBankTopics(topicsOf(positions)),
}: (typeof allExams)[number]) => {
  const placeTopics = topicsOf(positions);
  return {
    id,
    path,
    facultyShort: facultyOf(faculty).short,
    title,
    order,
    positions,
    placeTopics,
    rankedPlaces: rankedOf(positions),
    topics,
    numberOf: (topic: string) => placeTopics.indexOf(topic) + 1 || null,
  };
};

const ordered = sortBy(allExams, ["order"]);
const records = new Map(ordered.map((e) => [e.id, e]));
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

const pathOf = ({ faculty, exam }: ExamParams) => `/${faculty}/${exam}`;

export const examByParams = (params: ExamParams) => examByPath(pathOf(params));

const openPathOf = new Map(openExams.map((e) => [e.id, e.path]));

export const openExamPath = (id: string) => openPathOf.get(id);

const openExamAt = (path: string) => openByPath.get(path) ?? notFound();

export const examAt = (params: ExamParams) => openExamAt(pathOf(params));

export const examPathSchema = z
  .string()
  .refine((path) => openByPath.has(path))
  .transform(openExamAt);

export const requestExamSchema = examPathSchema.default(firstOpenExam);

export const inExam = (examId: string, href: string) =>
  `${examOf(examId).path}${href === "/" ? "" : href}`;

export function firstOpenExam() {
  const exam = openExams[0];
  if (!exam) throw new Error("no exam is open");
  return exam.id;
}

export const bankTopicsOf = (examId: string) =>
  withBankTopics(examOf(examId).topics);

export const canonicalExam = (content: ExamContent) =>
  openExamIds.find((id) => isOwn(examOf(id), content));

export const canonicalHref = (content: ExamContent, href: string) =>
  inExam(canonicalExam(content) ?? firstOpenExam(), href);

export const facultyExams = (faculty: string) =>
  ordered.filter((e) => e.faculty === faculty);

export function examRecord(id: string) {
  const exam = records.get(id);
  if (!exam) throw new Error(`exam ${id} is missing`);
  return exam;
}

type Exam = (typeof allExams)[number];

export function examLabel({ name, label }: Exam, locale: Locale) {
  const labels: Partial<Record<Locale, string>> = label ?? {};
  return labels[locale] ?? name;
}

const isCoded = ({ title, name }: Pick<Exam, "title" | "name">) =>
  title !== name;

export const examCode = (exam: Pick<Exam, "title" | "name">) =>
  isCoded(exam) ? exam.title : "none";

const examTitle = (exam: Exam, locale: Locale) =>
  isCoded(exam) ? exam.title : examLabel(exam, locale);

export const examHeading = (exam: Exam, locale: Locale) =>
  isCoded(exam)
    ? `${exam.title} · ${examLabel(exam, locale)}`
    : examLabel(exam, locale);

export const examNames = (id: string, locale: Locale) => {
  const exam = examRecord(id);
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

const tests = new Map(allTests.map((t) => [t.id, t]));

export const examTests = (id: string) =>
  examRecord(id).tests.flatMap((test) => tests.get(test) ?? []);

export const examSubject = (id: string) => examTests(id)[0]?.subject;

export const testForm = (examId: string): AnswerForm =>
  examTests(examId)[0]?.answers ?? "written";

export const testPenalty = (examId: string) => examTests(examId)[0]?.penalty;

export function pointsUnit(examId: string): PointsUnit {
  const { faculty } = examRecord(examId);
  const newest = maxBy(
    allAdmissions.filter((a) => a.faculty === faculty),
    (a) => a.year,
  );
  return newest?.scoring.exam.factor ? "test" : "admission";
}

export const officialPapers = (id: string) =>
  allVariants
    .filter(
      (v) => v.kind === "official" && examRecord(id).tests.includes(v.test),
    )
    .map((v) => v.taskIds);

export const examDates = (id: string) =>
  allAdmissions
    .flatMap((a) => a.schedule?.exams[id] ?? [])
    .map((sitting) => Date.parse(sitting.date));

export const examGroups = (locale: Locale) =>
  faculties
    .map((faculty) => ({
      ...pick(faculty, ["id", "short"]),
      city: facultyNames(faculty.id, locale).city,
      exams: openExams
        .filter((e) => e.faculty === faculty.id)
        .map((e) => ({
          ...pick(e, ["id", "path", "tone"]),
          title: examTitle(e, locale),
          code: examCode(e),
          subject: examSubject(e.id) ?? "",
          name: examLabel(e, locale),
          about: e.about !== undefined,
        })),
    }))
    .filter((group) => group.exams.length > 0);

export type ExamGroup = ReturnType<typeof examGroups>[number];
