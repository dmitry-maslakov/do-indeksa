import { isEqual, range, zipWith } from "es-toolkit";
import { routing } from "@/i18n/routing";
import { legacyPages } from "@/lib/legacy-addresses";
import { type Choice, choiceProblem } from "./answer/choice";
import { type ExamContent, isOwn, servesExam } from "./exam-content";
import { type Place, rankedOf } from "./places";
import {
  ownSource,
  type PaperExam,
  type PaperRound,
  paperExam,
  pastPaper,
  samePaper,
} from "./source";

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
  {
    programs,
    opened,
    openExams,
  }: { programs: number; opened: boolean; openExams: number },
) {
  if (!/^[a-z]+$/.test(id)) return "a faculty id is lower-case letters";
  if (reserved.has(id)) return `"${id}" is a reserved address`;
  if (opened && programs === 0)
    return "a faculty with an open exam has no programmes";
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
  test?: string;
  open: boolean;
  planned: boolean;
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
  if (exam.test) {
    if (exam.minutes !== undefined || exam.summary !== undefined)
      return "an exam with a test takes its minutes from it and has no summary";
    return;
  }
  if (!exam.summary) return "an exam without a test needs a summary";
  if (exam.open || exam.about || exam.sampleTasks)
    return "an exam without a test is closed, without about and sampleTasks";
}

function topicsProblem(
  { topics, test }: ExamRecord,
  { bankTopics, placeTopics }: ExamContext,
) {
  if (!topics) return test && "an exam with a test lists its topics";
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
  if (exam.open && exam.planned) return "an open exam is not planned";
  if ((exam.open || exam.planned) && !exam.label)
    return "an open or planned exam needs a label";
  const unsourced = refsProblem(
    [
      ...(exam.about?.rulesSources ?? []),
      ...(exam.about?.exemption?.sources ?? []),
    ],
    context,
  );
  if (unsourced) return unsourced;
  for (const sampleTask of exam.sampleTasks ?? []) {
    const task = context.taskOf(sampleTask);
    if (!task) return `unknown task "${sampleTask}"`;
    if (!isOwn(exam, task)) return `"${sampleTask}" is not a task of the exam`;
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
  known: Pick<ExamRecord, "id" | "topics" | "test">[],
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
      exam.test &&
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
  exams: Pick<ExamRecord, "id" | "topics" | "test">[],
) {
  const exam = exams.find((e) => e.test === test && !isOwn(e, task));
  if (exam) return `"${task.id}" is not a task of "${exam.id}"`;
}

export function sourceProblem(source: string, exams: PaperExam[]) {
  if (source === ownSource) return;
  const paper = pastPaper(source);
  if (!paper)
    return `source "${source}" is neither "${ownSource}" nor "<faculty> [<exam>] prijemni <year>[, <n>. rok|probni], zadatak <number>"`;
  if (!paperExam(paper, exams)) return `source "${source}" names no exam`;
}

export function officialTaskProblem(
  { id, source }: { id: string; source: string },
  place: PaperRound & { test: string; position: number },
  exams: (PaperExam & Pick<ExamRecord, "test">)[],
) {
  const paper = pastPaper(source);
  if (!paper) return;
  if (!samePaper(paper, place) || paper.position !== place.position)
    return `"${id}" is "${source}", not task ${place.position} of this paper`;
  if (paperExam(paper, exams)?.test !== place.test)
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

export function paperProblem(
  paper: PaperRound & { held?: string },
  others: (PaperRound & { id: string })[],
) {
  if (paper.held && Number(paper.held.slice(0, 4)) !== paper.year)
    return `held is not in ${paper.year}`;
  if (paper.sitting && paper.mock)
    return "a paper is either of a sitting or a mock";
  const same = others.find((other) => samePaper(other, paper));
  if (same) return `the same paper as "${same.id}"`;
}

export function weekOf(id: string, test: string) {
  const [, week, ending = test] =
    /^nedelja-(\d{4}-\d{2}-\d{2})(?:-(.+))?$/.exec(id) ?? [];
  const monday = new Date(`${week}T00:00:00Z`).getUTCDay() === 1;
  return monday && ending === test ? week : undefined;
}
