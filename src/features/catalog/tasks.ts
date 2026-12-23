import "server-only";
import { allTasks, allVariants, type Task } from "content-collections";
import { memoize, sortBy, sumBy, uniq } from "es-toolkit";
import { truncate } from "es-toolkit/compat";
import { LRUCache } from "lru-cache";
import type { Locale, useTranslations } from "next-intl";
import { z } from "zod";
import { renderMarkdown } from "@/lib/markdown";
import { sentForm } from "./boxes";
import {
  answerCount,
  choiceResult,
  isShort,
  keyOf,
  pickOf,
  type RenderedChoice,
} from "./choice";
import { servesExam } from "./exam-content";
import { canonicalExam, examOf, examOfPaper, inExam, testForm } from "./exams";
import { type AnswerForm, inForm, servesTest } from "./forms";
import { type Level, levelOf } from "./level";
import {
  answerAddsText,
  labelOf,
  type PartLabel,
  resultOf,
  uncheckedLetters,
} from "./parts";
import { type ExamSource, examSource } from "./source";
import { topicName, topics } from "./topics";

export interface TaskSummary {
  id: string;
  number: number | null;
  topic: string;
  difficulty: number;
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
    difficulty: task.difficulty,
    level: levelOf(task.difficulty),
    exam: sourceIn(examId, task),
  };
}

const unreleased = new Set(
  allVariants.flatMap((v) =>
    v.kind === "weekly" && !v.released ? v.taskIds : [],
  ),
);

const tasksIn = (form: AnswerForm) =>
  new Map(allTasks.map((t) => [t.id, inForm(t, form)]));

const byForm = { written: tasksIn("written"), choice: tasksIn("choice") };

export const getTask = (id: string, form: AnswerForm = "written") =>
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
    typesByTopic: perTopic((group) => uniq(group.map((t) => t.type))),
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

export function taskFacts(examId: string, id: string, form?: AnswerForm) {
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

type RenderedTask = {
  statement: string;
  figure: string;
  answer: string;
  hints: string[];
  solution: string;
  answerValues: string[];
  parts: PartLabel[];
  choice: RenderedChoice | null;
  unchecked: string[];
  answerText: boolean;
};

const rendered = new LRUCache<Task, RenderedTask>({
  maxSize: 32 * 1024 * 1024,
  sizeCalculation: (html) =>
    sumBy(
      [
        html.statement,
        html.figure,
        html.answer,
        html.solution,
        ...html.hints,
        ...html.parts.flatMap((p) => [p.prefix, p.suffix, p.caption]),
        ...(html.choice?.options ?? []),
      ],
      (part) => part?.length ?? 0,
    ) + 1,
});

const statements = new LRUCache<string, string>({
  maxSize: 8 * 1024 * 1024,
  sizeCalculation: (html) => html.length + 1,
});

export async function renderStatement(task: Task) {
  const cached = statements.get(task.id);
  if (cached !== undefined) return cached;
  const html = await renderMarkdown(task.text, task.id);
  statements.set(task.id, html);
  return html;
}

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

const partLabels = new LRUCache<Task, PartLabel[]>({
  maxSize: 2 * 1024 * 1024,
  sizeCalculation: (parts) =>
    sumBy(
      parts,
      (p) =>
        (p.prefix?.length ?? 0) +
        (p.suffix?.length ?? 0) +
        (p.caption?.length ?? 0),
    ) + 1,
});

export async function renderParts(task: Task) {
  const cached = partLabels.get(task);
  if (cached) return cached;
  const optional = (source: string | null) =>
    source && renderMarkdown(source, task.id);
  const parts = await Promise.all(
    labelsOf(task).map(async (p) => ({
      kind: p.kind,
      arity: p.arity,
      symbols: p.symbols,
      letter: p.letter,
      prefix: await optional(p.prefix),
      suffix: await optional(p.suffix),
      caption: await optional(p.caption),
    })),
  );
  partLabels.set(task, parts);
  return parts;
}

const choices = new LRUCache<string, RenderedChoice>({
  maxSize: 2 * 1024 * 1024,
  sizeCalculation: (choice) => sumBy(choice.options, (o) => o.length) + 1,
});

export async function renderChoice({ id, choice }: Task) {
  if (!choice) return null;
  const cached = choices.get(id);
  if (cached) return cached;
  const rendered = {
    many: choice.many,
    options: await Promise.all(
      choice.options.map((option) => renderMarkdown(option, id)),
    ),
    short: choice.options.every(isShort),
  };
  choices.set(id, rendered);
  return rendered;
}

export async function renderTask(id: string, form?: AnswerForm) {
  const task = getTask(id, form);
  if (!task) return null;
  const cached = rendered.get(task);
  if (cached) return cached;
  const render = (source: string) => renderMarkdown(source, id);
  const unchecked = uncheckedLetters(task.text, labelsOf(task));
  const html = {
    statement: await renderStatement(task),
    figure: figureOf(id),
    answer: await render(
      task.answer ??
        (task.choice ? choiceResult(task.choice) : resultOf(task.check)),
    ),
    hints: await Promise.all(task.hints.map(render)),
    solution: await render(task.solution),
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
  rendered.set(task, html);
  return html;
}

const titleLength = 60;
const descriptionLength = 160;

const cut = (text: string, length: number) =>
  truncate(text, { length, separator: " ", omission: "…" });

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
  return cut(taskHeading(examId, task, locale, meta), titleLength);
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
