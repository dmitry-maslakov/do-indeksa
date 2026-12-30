import { createHash } from "node:crypto";
import { glob, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { defineCollection } from "@content-collections/core";
import { compact, sumBy } from "es-toolkit";
import { z } from "zod";
import { routing } from "@/i18n/routing";
import { excerpt, headline, preview } from "@/lib/plain-text";
import { answerProblem, parseMath } from "./answer/checker";
import { choiceResult, optionLetters } from "./answer/choice";
import { servesTest, taskForms } from "./answer/forms";
import {
  labelOf,
  markupOf,
  maxParts,
  onlyYesNo,
  partProblem,
  partSchema,
  resultOf,
  statementLetters,
} from "./answer/parts";
import { symbolNames } from "./answer/symbols";
import {
  checkFaculty,
  examList,
  isoDate,
  link,
  linkKey,
  md,
  namesOf,
  paperExams,
  publish,
  ref,
  renders,
  root,
  withIds,
} from "./content-build";
import {
  examProblem,
  examsProblem,
  facultyProblem,
  placesProblem,
  refsProblem,
  sourceProblem,
  taskProblem,
} from "./content-rules";
import { topicsOf } from "./places";
import { iconNames, tones } from "./topic-look";

const keyRevOf = (expected: string[]) =>
  createHash("sha256")
    .update(JSON.stringify(expected))
    .digest("hex")
    .slice(0, 12);

const tasksFile = process.env.TASKS_FILE ?? ".content-collections/tasks.json";

const choiceSchema = z.strictObject({
  many: z.boolean().default(false),
  options: z.array(z.string().min(1)).min(2).max(optionLetters.length),
  correct: z.array(z.enum(optionLetters)).min(1),
});

const localized = z.record(z.enum(routing.locales), z.string().min(1));

const penalty = z.strictObject({
  wrong: z.union([
    z.strictObject({ share: z.number().gt(0).lt(1) }),
    z.strictObject({ points: z.number().positive() }),
  ]),
  blank: z.number().positive(),
});
const placeWorth = {
  points: z.number().int().positive(),
  minutes: z.number().int().positive(),
};

export const topics = defineCollection({
  name: "topics",
  directory: `${root}/topics`,
  include: "*.yaml",
  parser: "yaml",
  schema: z.strictObject({
    name: localized,
    icon: z.union([
      z.strictObject({ text: z.string().min(1).max(3) }),
      z.strictObject({ name: z.enum(iconNames) }),
    ]),
    tone: z.enum(tones),
    keys: z.array(z.enum(symbolNames)).min(1),
    types: z.array(z.string().regex(/^[a-z]+(-[a-z]+)*$/)).min(1),
  }),
  transform: (topic) => ({ ...topic, id: topic._meta.path }),
});

async function figureOf(id: string, origin: string) {
  const svg = await readFile(
    path.join(root, "tasks", `${id}.svg`),
    "utf8",
  ).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  return svg === null ? null : publish(svg, origin);
}

export const tasks = defineCollection({
  name: "tasks",
  directory: `${root}/tasks`,
  include: "*.md",
  schema: z.strictObject({
    content: z.string().min(1),
    topic: z.string(),
    difficulty: z.number().int().min(1).max(5),
    source: z.string().min(1),
    origin: z.string().min(1).optional(),
    answer: z.string().min(1).optional(),
    check: z.array(partSchema).min(1).max(maxParts).optional(),
    choice: choiceSchema.optional(),
    scoring: z.enum(["proportional", "whole"]).default("proportional"),
    hints: z.array(z.string().min(1)).max(3).default([]),
    solution: z.string().min(1),
    type: z.string().min(1),
    exams: examList,
  }),
  transform: async (
    {
      content,
      origin: provenance,
      answer,
      check,
      choice,
      hints,
      solution,
      ...task
    },
    { documents, cache },
  ) => {
    const origin = task._meta.filePath;
    const topic = documents(topics).find((t) => t._meta.path === task.topic);
    if (!topic) throw new Error(`${origin}: unknown topic "${task.topic}"`);
    if (!topic.types.includes(task.type)) {
      throw new Error(`${origin}: unknown type "${task.type}"`);
    }
    const unfit = examsProblem(task, withIds(documents(exams)));
    if (unfit) throw new Error(`${origin}: ${unfit}`);
    const unsourced = sourceProblem(
      task.source,
      paperExams(documents(exams), documents(faculties)),
    );
    if (unsourced) throw new Error(`${origin}: ${unsourced}`);
    const unanswerable = taskProblem({ answer, check, choice });
    if (unanswerable) throw new Error(`${origin}: ${unanswerable}`);
    const markup = check?.map(markupOf) ?? [];
    const invalid = markup.find(
      (c) => c.kind !== "yesno" && !parseMath(c.expected).isValid,
    );
    if (invalid) {
      throw new Error(`${origin}: cannot parse expected "${invalid.expected}"`);
    }
    const title = headline(content);
    if (!title) throw new Error(`${origin}: the statement gives no title`);
    if (onlyYesNo(markup)) {
      throw new Error(
        `${origin}: a yes/no part needs a part that justifies it`,
      );
    }
    const letters = statementLetters(content);
    markup.forEach((c, i) => {
      const problem = partProblem(c, letters);
      if (problem) throw new Error(`${origin}: part ${i + 1}: ${problem}`);
      const unsent = answerProblem(c);
      if (unsent)
        throw new Error(
          `${origin}: part ${i + 1}: expected "${c.expected}" ${unsent}`,
        );
    });
    await renders(
      cache,
      compact([
        content,
        answer,
        solution,
        ...hints,
        ...(choice?.options ?? []),
      ]),
      origin,
    );
    await renders(
      cache,
      compact([
        check && !answer && resultOf(markup),
        choice && choiceResult(choice),
      ]),
      `${origin}: result`,
    );
    for (const [i, c] of markup.entries()) {
      const { prefix, suffix, caption } = labelOf(c, i, markup.length);
      await renders(
        cache,
        compact([prefix, suffix, caption]),
        `${origin}: part ${i + 1}`,
      );
    }
    const choiceRev = choice
      ? keyRevOf([...choice.options, ...choice.correct])
      : null;
    return {
      id: task._meta.path,
      ...task,
      text: content,
      figure: await figureOf(task._meta.path, origin),
      excerpt: excerpt(content),
      preview: preview(content),
      headline: title,
      answer: answer ?? null,
      hints,
      solution,
      check: markup,
      choice: choice ?? null,
      keyRev:
        choiceRev && !check
          ? choiceRev
          : keyRevOf(markup.map((c) => c.expected)),
      choiceRev,
    };
  },
  onSuccess: (records) => writeFile(tasksFile, JSON.stringify(records)),
});

export const faculties = defineCollection({
  name: "faculties",
  directory: `${root}/faculties`,
  include: "*.yaml",
  parser: "yaml",
  schema: z.strictObject({
    short: z.string().min(1),
    name: z.string().min(1),
    nameLocative: z.string().min(1),
    university: z.string().min(1),
    universityGenitive: z.string().min(1),
    city: z.string().min(1),
    cityLocative: z.string().min(1),
    cityLabel: z
      .strictObject({ ru: z.string().min(1), en: z.string().min(1) })
      .optional(),
    site: z.url(),
    order: z.number().int(),
    checked: isoDate.optional(),
    links: z.record(linkKey, link).default({}),
    cutoffs: z
      .strictObject({
        source: z.string().min(1),
        table: linkKey,
        note: z.string().min(1),
      })
      .optional(),
  }),
  transform: async (faculty, { documents }) => {
    const programs = await Array.fromAsync(
      glob(`${root}/programs/${faculty._meta.path}/*.md`),
    );
    const origin = faculty._meta.filePath;
    const id = faculty._meta.path;
    const open = documents(exams).filter((e) => e.open);
    const problem = facultyProblem(id, {
      programs: programs.length,
      opened: open.some((e) => e.faculty === id),
      openExams: open.length,
    });
    if (problem) throw new Error(`${origin}: ${problem}`);
    const unlinked = refsProblem(
      faculty.cutoffs ? [{ link: faculty.cutoffs.table }] : [],
      { links: Object.keys(faculty.links), years: [] },
    );
    if (unlinked) throw new Error(`${origin}: ${unlinked}`);
    return { ...faculty, id };
  },
});

export const admissionYears = defineCollection({
  name: "admissionYears",
  directory: `${root}/admissions`,
  include: "*/*.yaml",
  parser: "yaml",
  schema: z.object({}),
});

export const tests = defineCollection({
  name: "tests",
  directory: `${root}/tests`,
  include: "*.yaml",
  parser: "yaml",
  schema: z.strictObject({
    faculty: z.string(),
    subject: z.enum(["math", "physics", "logic"]),
    answers: z.enum(taskForms),
    options: z.number().int().min(2).max(optionLetters.length).optional(),
    minutes: z.number().int().positive(),
    penalty: penalty.optional(),
    positions: z
      .array(
        z.union([
          z.strictObject({ topic: z.string(), ...placeWorth }),
          z.strictObject({
            difficulty: z.array(z.number().int().min(1).max(5)).min(1),
            ...placeWorth,
          }),
        ]),
      )
      .min(1),
  }),
  transform: (test, { documents }) => {
    const origin = test._meta.filePath;
    const { positions } = test;
    checkFaculty(test.faculty, documents(faculties), origin);
    if ((test.options || test.penalty) && test.answers !== "choice") {
      throw new Error(`${origin}: only a choice test has options or a penalty`);
    }
    const topicIds = new Set(documents(topics).map((t) => t._meta.path));
    const covered = new Set(
      documents(tasks)
        .filter((t) => servesTest(test.answers, t))
        .map((t) => t.topic),
    );
    const problem = placesProblem(positions);
    if (problem) throw new Error(`${origin}: ${problem}`);
    const placeTopics = topicsOf(positions);
    const unknown = placeTopics.find((topic) => !topicIds.has(topic));
    if (unknown) throw new Error(`${origin}: unknown topic "${unknown}"`);
    const empty = placeTopics.find((topic) => !covered.has(topic));
    if (empty) throw new Error(`${origin}: no tasks for "${empty}"`);
    const minutes = sumBy(positions, (p) => p.minutes);
    if (minutes !== test.minutes) {
      throw new Error(`${origin}: positions take ${minutes} minutes`);
    }
    return { ...test, id: test._meta.path };
  },
});

export const exams = defineCollection({
  name: "exams",
  directory: `${root}/exams`,
  include: "*.yaml",
  parser: "yaml",
  schema: z
    .strictObject({
      faculty: z.string(),
      title: z.string().min(1),
      name: z.string().min(1),
      officialName: z.string().min(1).optional(),
      label: z
        .strictObject({ ru: z.string().min(1), en: z.string().min(1) })
        .optional(),
      tone: z.enum(tones).optional(),
      topics: z.array(z.string()).min(1).optional(),
      test: z.string().optional(),
      tests: z.tuple([z.string()]).optional(),
      points: z.number().int().positive(),
      minutes: z.number().int().positive().optional(),
      summary: z.string().min(1).optional(),
      open: z.boolean().default(false),
      planned: z.boolean().default(false),
      order: z.number().int(),
      sampleTasks: z.array(z.string()).length(3).optional(),
      about: z
        .strictObject({
          checked: isoDate.optional(),
          grading: z.enum(["method", "answer"]),
          aids: z.array(z.enum(["calculator", "formulas"])).default([]),
          rulesSources: z.array(ref).min(1),
          syllabus: link
            .extend({ areas: z.number().int().positive() })
            .optional(),
          papers: link,
          exemption: z
            .strictObject({ text: md, sources: z.array(ref).min(1) })
            .optional(),
        })
        .optional(),
    })
    .transform(({ tests, test = tests?.[0], ...exam }) => ({ ...exam, test })),
  transform: async (exam, { documents, cache, collection }) => {
    const origin = exam._meta.filePath;
    const id = exam._meta.path;
    const { faculty } = exam;
    checkFaculty(faculty, documents(faculties), origin);
    if (!id.startsWith(`${faculty}-`)) {
      throw new Error(`${origin}: an exam id starts with "${faculty}-"`);
    }
    const test = documents(tests).find((t) => t._meta.path === exam.test);
    if (exam.test && !test) {
      throw new Error(`${origin}: unknown test "${exam.test}"`);
    }
    if (test && test.faculty !== faculty) {
      throw new Error(`${origin}: "${exam.test}" is not a test of ${faculty}`);
    }
    const positions = test?.positions ?? [];
    if (test && sumBy(positions, (p) => p.points) !== exam.points) {
      throw new Error(`${origin}: the test does not add up to ${exam.points}`);
    }
    const segment = id.slice(faculty.length + 1);
    const links = documents(faculties).find(
      (f) => f._meta.path === faculty,
    )?.links;
    const problem = examProblem(
      { ...exam, id, segment },
      {
        exams: withIds(await collection.documents()),
        links: Object.keys(links ?? {}),
        years: namesOf(documents(admissionYears), faculty).map(Number),
        bankTopics: documents(topics).map((t) => t._meta.path),
        placeTopics: topicsOf(positions),
        taskOf: (task) => documents(tasks).find((t) => t._meta.path === task),
      },
    );
    if (problem) throw new Error(`${origin}: ${problem}`);
    await renders(cache, compact([exam.about?.exemption?.text]), origin);
    return {
      ...exam,
      id,
      segment,
      path: `/${faculty}/${segment}`,
      positions: positions.map((p, i) => ({ number: i + 1, ...p })),
      minutes: test?.minutes ?? exam.minutes,
    };
  },
});
