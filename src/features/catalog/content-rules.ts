import { isEqual, range, zipWith } from "es-toolkit";
import { routing } from "@/i18n/routing";
import { legacyPages } from "@/lib/legacy-addresses";
import { type Choice, choiceProblem } from "./choice";
import { type ExamContent, isOwn, servesExam } from "./exam-content";
import { type Place, rankedOf } from "./places";
import { ownSource, type PaperExam, paperExam, pastPaper } from "./source";

export type Ref = { cycle: number; section?: string } | { link: string };

const reserved = new Set<string>([
  ...routing.locales,
  ...["privacy", "terms", "api", "sitemap", "robots", "404", "opengraph-image"],
  ...legacyPages().flatMap(({ source }) =>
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
  sampleTasks?: string[];
  about?: { rulesSources: Ref[]; exemption?: { sources: Ref[] } };
}

export interface ExamContext {
  exams: Pick<ExamRecord, "id" | "faculty" | "title" | "order">[];
  links: string[];
  years: number[];
  bankTopics: string[];
  placeTopics: string[];
  taskOf: (id: string) => ExamContent | undefined;
}

type RefContext = Pick<ExamContext, "links" | "years">;

function refProblem(ref: Ref, { links, years }: RefContext) {
  if ("link" in ref) {
    if (!links.includes(ref.link))
      return `the faculty has no link "${ref.link}"`;
  } else if (!years.includes(ref.cycle)) {
    return `the faculty has no admissions for ${ref.cycle}`;
  }
}

export function refsProblem(refs: Ref[], context: RefContext) {
  for (const ref of refs) {
    const problem = refProblem(ref, context);
    if (problem) return problem;
  }
}

function closedProblem(exam: ExamRecord) {
  if (exam.tests.length > 0) {
    if (exam.minutes !== undefined || exam.summary !== undefined)
      return "an exam with tests takes its minutes from them and has no summary";
    return;
  }
  if (!exam.summary) return "an exam without tests needs a summary";
  if (exam.open || exam.about || exam.sampleTasks)
    return "an exam without tests is closed, without about and sampleTasks";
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
  const unsourced = refsProblem(
    [
      ...(exam.about?.rulesSources ?? []),
      ...(exam.about?.exemption?.sources ?? []),
    ],
    context,
  );
  if (unsourced) return unsourced;
  const { id, topics = context.placeTopics } = exam;
  for (const sampleTask of exam.sampleTasks ?? []) {
    const task = context.taskOf(sampleTask);
    if (!task) return `unknown task "${sampleTask}"`;
    if (!isOwn({ id, topics }, task))
      return `"${sampleTask}" is not a task of the exam`;
  }
}

export function examsProblem(
  { topic, exams = [] }: ExamContent,
  known: Pick<ExamRecord, "id" | "topics">[],
) {
  for (const id of exams) {
    const exam = known.find((e) => e.id === id);
    if (!exam) return `unknown exam "${id}"`;
    if (!isOwn(exam, { topic })) return `"${id}" has no topic "${topic}"`;
  }
}

type Listed = Pick<ExamContent, "exams">;

export function methodProblem({ exams = [] }: Listed, theory: Listed) {
  const missed = exams.find((id) => !servesExam(id, theory));
  if (missed) return `the theory of the topic is not for "${missed}"`;
}

export function sectionsProblem(
  limits: Record<string, string[]>,
  theory: ExamContent & { titles: string[] },
  known: Pick<ExamRecord, "id" | "topics" | "tests">[],
) {
  for (const [title, exams] of Object.entries(limits)) {
    if (!theory.titles.includes(title)) return `no section "${title}"`;
    const problem =
      examsProblem({ topic: theory.topic, exams }, known) ??
      methodProblem({ exams }, theory);
    if (problem) return `section "${title}": ${problem}`;
  }
  const bare = known.find(
    (exam) =>
      exam.tests.length > 0 &&
      theory.titles.length > 0 &&
      isOwn(exam, theory) &&
      theory.titles.every(
        (title) => !servesExam(exam.id, { exams: limits[title] }),
      ),
  );
  if (bare) return `no section is for "${bare.id}", name the exams in exams`;
}

export function testTaskProblem(
  test: string,
  task: ExamContent & { id: string },
  exams: Pick<ExamRecord, "id" | "topics" | "tests">[],
) {
  const exam = exams.find((e) => e.tests.includes(test) && !isOwn(e, task));
  if (exam) return `"${task.id}" is not a task of "${exam.id}"`;
}

export function sourceProblem(source: string, exams: PaperExam[]) {
  if (source === ownSource) return;
  const paper = pastPaper(source);
  if (!paper)
    return `source "${source}" is neither "${ownSource}" nor "<faculty> [<exam>] prijemni <year>, zadatak <number>"`;
  if (!paperExam(paper, exams)) return `source "${source}" names no exam`;
}

export function officialTaskProblem(
  { id, source }: { id: string; source: string },
  place: { test: string; year?: number; position: number },
  exams: (PaperExam & Pick<ExamRecord, "tests">)[],
) {
  const paper = pastPaper(source);
  if (!paper) return;
  if (paper.year !== place.year || paper.position !== place.position)
    return `"${id}" is task ${paper.position} of ${paper.year}, not ${place.position}`;
  const exam = paperExam(paper, exams);
  if (!exam?.tests.includes(place.test))
    return `"${id}" is from a past paper of another exam`;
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

export function placeProblem(place: Place, task: { difficulty: number }) {
  if ("topic" in place) return;
  if (!place.difficulty.includes(task.difficulty))
    return `is not of difficulty ${place.difficulty.join(" or ")}`;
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
