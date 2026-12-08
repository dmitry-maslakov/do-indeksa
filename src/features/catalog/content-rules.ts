import { isEqual, range, zipWith } from "es-toolkit";
import { routing } from "@/i18n/routing";
import { legacyPages } from "@/lib/legacy-addresses";
import { type Choice, choiceProblem } from "./choice";
import { type Place, rankedOf } from "./places";

export type Ref = { cycle: number; section?: string } | { link: string };

const reserved = new Set<string>([
  ...routing.locales,
  ...["privacy", "terms", "api", "sitemap", "robots", "404", "opengraph-image"],
  ...legacyPages.flatMap(({ source }) =>
    (source.split("/")[1] ?? "").replace(/[()]/g, "").split("|"),
  ),
]);

const examPages = ["programs", "about"];

export function facultyProblem(
  id: string,
  { programs, openExams }: { programs: number; openExams: number },
) {
  if (!/^[a-z]+$/.test(id)) return "a faculty id is lower-case letters";
  if (reserved.has(id)) return `"${id}" is a reserved address`;
  if (programs === 0) return "the faculty has no programmes";
  if (openExams === 0)
    return "no exam is open; set open: true in one exams/<faculty>-<segment>.yaml";
}

export interface ExamRecord {
  id: string;
  faculty: string;
  segment: string;
  title: string;
  order: number;
  topics?: string[];
  tests: string[];
  open: boolean;
  minutes?: number;
  summary?: string;
  label?: object;
  sampleTask?: string;
  about?: { rulesSources: Ref[]; exemption?: { sources: Ref[] } };
}

export interface ExamContext {
  exams: Pick<ExamRecord, "id" | "faculty" | "title" | "order">[];
  links: string[];
  years: number[];
  bankTopics: string[];
  placeTopics: string[];
  topicOf: (task: string) => string | undefined;
}

function refProblem(ref: Ref, { links, years }: ExamContext) {
  if ("link" in ref) {
    if (!links.includes(ref.link))
      return `the faculty has no link "${ref.link}"`;
  } else if (!years.includes(ref.cycle)) {
    return `the faculty has no admissions for ${ref.cycle}`;
  }
}

function closedProblem(exam: ExamRecord) {
  if (exam.tests.length > 0) {
    if (exam.minutes !== undefined || exam.summary !== undefined)
      return "an exam with tests takes its minutes from them and has no summary";
    return;
  }
  if (!exam.summary) return "an exam without tests needs a summary";
  if (exam.open || exam.about || exam.sampleTask)
    return "an exam without tests is closed, without about and sampleTask";
}

function topicsProblem(
  { topics, tests }: ExamRecord,
  { bankTopics, placeTopics }: ExamContext,
) {
  if (!topics) {
    if (tests.length > 0 && placeTopics.length === 0)
      return "an exam whose places have no topics lists its topics";
    return;
  }
  const unknown = topics.find((topic) => !bankTopics.includes(topic));
  if (unknown) return `unknown topic "${unknown}"`;
  const repeated = topics.find((topic, i) => topics.indexOf(topic) !== i);
  if (repeated) return `the topic "${repeated}" is listed twice`;
  const missed = placeTopics.find((topic) => !topics.includes(topic));
  if (missed) return `topics miss "${missed}", the topic of a place`;
}

export function examProblem(exam: ExamRecord, context: ExamContext) {
  if (!/^[a-z0-9]+$/.test(exam.segment) || examPages.includes(exam.segment))
    return `"${exam.segment}" cannot be the address of an exam`;
  const twin = context.exams.find(
    (e) =>
      e.id !== exam.id &&
      e.faculty === exam.faculty &&
      (e.title === exam.title || e.order === exam.order),
  );
  if (twin) return `"${twin.id}" has the same title or order`;
  const closed = closedProblem(exam);
  if (closed) return closed;
  const listed = topicsProblem(exam, context);
  if (listed) return listed;
  if (exam.open && !exam.label) return "an open exam needs a label";
  if (exam.about && !exam.open) return "only an open exam has an about page";
  const refs = [
    ...(exam.about?.rulesSources ?? []),
    ...(exam.about?.exemption?.sources ?? []),
  ];
  for (const ref of refs) {
    const problem = refProblem(ref, context);
    if (problem) return problem;
  }
  const { sampleTask } = exam;
  if (!sampleTask) return;
  const topic = context.topicOf(sampleTask);
  if (!topic) return `unknown task "${sampleTask}"`;
  if (!(exam.topics ?? context.placeTopics).includes(topic))
    return `"${sampleTask}" is not a task of a topic of the exam`;
}

export function taskProblem({
  answer,
  check,
  choice,
}: {
  answer?: string;
  check?: unknown[];
  choice?: Choice;
}) {
  if (!check && !choice)
    return "a task is answered by check, by choice or both";
  if (!check && answer) return "a choice task shows its correct options";
  const problem = choice && choiceProblem(choice);
  return problem && `choice: ${problem}`;
}

const climbs = (values: number[]) =>
  values.every((value, i) => value >= (values[i - 1] ?? value));

export function placesProblem(places: Place[]) {
  const ranks = rankedOf(places).map((p) => p.difficulty);
  if (ranks.length === 0) return;
  if (ranks.length < places.length)
    return "either every place has a topic or none has";
  const lows = ranks.map((r) => Math.min(...r));
  const highs = ranks.map((r) => Math.max(...r));
  if (
    !isEqual(
      ranks,
      zipWith(lows, highs, (low, high) => range(low, high + 1)),
    )
  )
    return "the difficulties of a place go up one by one";
  if (![lows, highs].every(climbs))
    return "places without topics go from easy to hard";
}

export function placeProblem(
  place: Place,
  task: { topic: string; difficulty: number },
  topicLists: string[][],
) {
  if ("topic" in place) return;
  if (!place.difficulty.includes(task.difficulty))
    return `is not of difficulty ${place.difficulty.join(" or ")}`;
  if (topicLists.some((topics) => !topics.includes(task.topic)))
    return "is not of a topic of the exam";
}

export function variantProblem(variant: {
  kind: string;
  year?: number;
  held?: string;
}) {
  if (!variant.held) return;
  if (variant.kind !== "official") return "only an official variant is held";
  if (Number(variant.held.slice(0, 4)) !== variant.year)
    return `held is not in ${variant.year}`;
}
