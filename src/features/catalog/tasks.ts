import "server-only";
import { allVariants, type Task } from "content-collections";
import { memoize, sortBy } from "es-toolkit";
import type { Locale, useTranslations } from "next-intl";
import { z } from "zod";
import { cut } from "@/lib/cut";
import { labelledMarkdown, renderMarkdown } from "@/lib/markdown";
import { sentForm } from "./answer/boxes";
import {
  answerCount,
  choiceResult,
  isShort,
  keyOf,
  pickOf,
} from "./answer/choice";
import { inForm, servesTest, type TaskForm } from "./answer/forms";
import {
  answerAddsText,
  labelOf,
  resultOf,
  uncheckedLetters,
} from "./answer/parts";
import { servesExam } from "./exam-content";
import { canonicalExam, examOf, examOfPaper, inExam, testForm } from "./exams";
import { htmlCache } from "./html-cache";
import { type Level, levelOf } from "./level";
import { type ExamSource, examSource } from "./source";
import { allTasks } from "./task-store";
import { topicName, topics } from "./topics";

export interface TaskSummary {
  id: string;
  number: number | null;
  topic: string;
  level: Level;
  exam: ExamSource | null;
}

export function sourceIn(
  examId: string,
  { source }: Pick<Task, "source">,
): ExamSource | null {
  const paper = examSource(source);
  const exam = examOfPaper(source);
  if (!paper || !exam) return paper;
  if (exam.id === examId) return { ...paper, faculty: "own" };
  const { facultyShort } = examOf(examId);
  return exam.facultyShort === facultyShort
    ? { ...paper, faculty: `${facultyShort} ${exam.title}` }
    : paper;
}

export const isOwnPaper = (examId: string, task: Pick<Task, "source">) =>
  sourceIn(examId, task)?.faculty === "own";

export function summarize(examId: string, task: Task): TaskSummary {
  return {
    id: task.id,
    number: examOf(examId).numberOf(task.topic),
    topic: task.topic,
    level: levelOf(task.difficulty),
    exam: sourceIn(examId, task),
  };
}

const unreleased = new Set(
  allVariants.flatMap((v) =>
    v.kind === "weekly" && !v.released ? v.taskIds : [],
  ),
);

const tasksIn = (form: TaskForm) =>
  new Map(allTasks.map((t) => [t.id, inForm(t, form)]));

const byForm = { written: tasksIn("written"), choice: tasksIn("choice") };

export const getTask = (id: string, form: TaskForm = "written") =>
  byForm[form].get(id);

export const tasks = [...byForm.written.values()].filter(
  (t) => !unreleased.has(t.id),
);

export function taskIn(examId: string, id: string) {
  const task = getTask(id);
  return task && servesExam(examId, task) ? task : undefined;
}

export function taskHref(examId: string, id: string) {
  const task = getTask(id);
  const exam =
    task && (servesExam(examId, task) ? examId : canonicalExam(task));
  return exam && inExam(exam, `/bank/${id}`);
}

export const bankOf = memoize((examId: string) => {
  const form = testForm(examId);
  const own = sortBy(
    tasks.filter((t) => servesExam(examId, t)),
    [(t) => Number((sourceIn(examId, t)?.faculty ?? "own") !== "own")],
  );
  const byTopic = Map.groupBy(own, (t) => t.topic);
  const perTopic = (pick: (group: Task[]) => string[]) =>
    new Map(Array.from(byTopic, ([topic, group]) => [topic, pick(group)]));
  const idsOf = (group: Task[]) => group.map((t) => t.id);
  return {
    tasks: own,
    idsByTopic: perTopic(idsOf),
    testIdsByTopic: perTopic((group) =>
      idsOf(group).filter((id) => servesTest(form, getTask(id, form))),
    ),
  };
});

const ordinalsOf = memoize((examId: string) => {
  const ours = allTasks.filter(
    (t) => servesExam(examId, t) && !examSource(t.source),
  );
  const groups = [...Map.groupBy(ours, (t) => t.topic).values()];
  return new Map(
    groups.flatMap((group) => group.map((t, i) => [t.id, i + 1] as const)),
  );
});

export function taskFacts(examId: string, id: string, form?: TaskForm) {
  const task = getTask(id, form);
  if (!task) throw new Error(`unknown task ${id}`);
  const exam = examSource(task.source);
  return {
    task_id: id,
    topic: task.topic,
    task_type: task.type,
    difficulty: task.difficulty,
    level: levelOf(task.difficulty),
    exam_year: exam?.year,
    exam_position:
      exam?.position ?? examOf(examId).numberOf(task.topic) ?? undefined,
    key_rev: task.keyRev,
    hints_available: task.hints.length,
    parts: task.choice ? answerCount(task.choice) : task.check.length,
    choice: task.choice ? pickOf(task.choice) : undefined,
  };
}

export const taskIdSchema = z
  .string()
  .refine((id) => getTask(id) !== undefined);

async function render(
  source: string,
  id: string,
  labelled?: typeof labelledMarkdown,
) {
  const key = labelled ? `labelled:${source}` : source;
  const html =
    htmlCache.get(key) ?? (await renderMarkdown(source, id, labelled));
  htmlCache.set(key, html);
  return html;
}

export const renderStatement = ({ id, text }: Task) => render(text, id);

const statementPixels = 18;

export function figureOf(id: string) {
  const figure = getTask(id)?.figure;
  return figure
    ? `<img src="${figure.src}" alt="" width="${figure.width}" height="${figure.height}" class="mt-4 block h-auto max-w-full" style="width:${figure.width / statementPixels}em">`
    : "";
}

const symbolsByTopic = new Map(topics.map((t) => [t.id, t.keys]));

const labelsOf = (task: Task) =>
  task.check.map((c, i, all) =>
    labelOf(c, i, all.length, symbolsByTopic.get(task.topic)),
  );

export function renderParts(task: Task) {
  const optional = (source: string | null) => source && render(source, task.id);
  return Promise.all(
    labelsOf(task).map(async (p) => ({
      ...p,
      prefix: await optional(p.prefix),
      suffix: await optional(p.suffix),
      caption: await optional(p.caption),
    })),
  );
}

export async function renderChoice({ id, choice }: Task) {
  if (!choice) return null;
  return {
    many: choice.many,
    options: await Promise.all(
      choice.options.map((option) => render(option, id, labelledMarkdown)),
    ),
    short: choice.options.every(isShort),
  };
}

export const answerSource = ({ answer, choice, check }: Task) =>
  answer ?? (choice ? choiceResult(choice) : resultOf(check));

export async function renderTask(id: string, form?: TaskForm) {
  const task = getTask(id, form);
  if (!task) return null;
  const unchecked = uncheckedLetters(task.text, labelsOf(task));
  return {
    statement: await renderStatement(task),
    figure: figureOf(id),
    answer: await render(answerSource(task), id),
    hints: await Promise.all(task.hints.map((hint) => render(hint, id))),
    solution: await render(task.solution, id),
    answerValues: task.choice
      ? keyOf(task.choice)
      : task.check.map((c) => sentForm(c) ?? c.expected),
    parts: await renderParts(task),
    choice: await renderChoice(task),
    unchecked,
    answerText:
      unchecked.length > 0 ||
      (task.answer !== null &&
        answerAddsText(
          task.answer,
          task.check.map((c) => c.expected),
        )),
  };
}

const subjectLength = 70;
const descriptionLength = 160;

function heading(
  examId: string,
  task: Task,
  locale: Locale,
  meta: ReturnType<typeof useTranslations<"Metadata">>,
) {
  const topic = topicName(task.topic, locale);
  const exam = examSource(task.source);
  if (exam) {
    const place = meta("examTaskPlace", { ...exam, year: String(exam.year) });
    return { place, subject: topic };
  }
  const number = ordinalsOf(examId).get(task.id);
  if (number === undefined) throw new Error(`unknown task ${task.id}`);
  return {
    place: meta("taskPlace", { topic, number }),
    subject: task.headline,
  };
}

export function taskHeading(
  examId: string,
  task: Task,
  locale: Locale,
  meta: ReturnType<typeof useTranslations<"Metadata">>,
) {
  return meta("task", heading(examId, task, locale, meta));
}

export function taskTitle(
  examId: string,
  task: Task,
  locale: Locale,
  meta: ReturnType<typeof useTranslations<"Metadata">>,
) {
  const { place, subject } = heading(examId, task, locale, meta);
  return meta("task", { place, subject: cut(subject, subjectLength) });
}

export function taskDescription(
  examId: string,
  task: Task,
  subject: string,
  locale: Locale,
  meta: ReturnType<typeof useTranslations<"Metadata">>,
) {
  const { place } = heading(examId, task, locale, meta);
  return cut(
    meta("taskDescription", {
      place,
      subject,
      exam: examSource(task.source) ? "yes" : "no",
      excerpt: task.excerpt,
    }),
    descriptionLength,
  );
}
