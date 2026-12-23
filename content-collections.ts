import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  type Context,
  defineCollection,
  defineConfig,
} from "@content-collections/core";
import { compact, isEqual, sumBy, uniqBy, uniqWith } from "es-toolkit";
import { z } from "zod";
import {
  admissionProblem,
  moduleIdsOf,
  programProblem,
} from "./src/features/admission/content-rules";
import { answerProblem, parseMath } from "./src/features/catalog/checker";
import { choiceResult, optionLetters } from "./src/features/catalog/choice";
import {
  examProblem,
  examsProblem,
  facultyProblem,
  heldProblem,
  methodProblem,
  officialTaskProblem,
  placeProblem,
  placesProblem,
  refsProblem,
  sectionsProblem,
  sourceProblem,
  taskProblem,
  testTaskProblem,
} from "./src/features/catalog/content-rules";
import { answerForms, servesTest } from "./src/features/catalog/forms";
import {
  labelOf,
  markupOf,
  maxParts,
  onlyYesNo,
  partProblem,
  partSchema,
  resultOf,
  statementLetters,
} from "./src/features/catalog/parts";
import { topicsOf } from "./src/features/catalog/places";
import { symbolNames } from "./src/features/catalog/symbols";
import { iconNames, tones } from "./src/features/catalog/topic-look";
import { images, sections, theoryMarkdown } from "./src/features/theory/blocks";
import { routing } from "./src/i18n/routing";
import { renderMarkdown } from "./src/lib/markdown";
import { excerpt, headline, preview } from "./src/lib/plain-text";

const keyRevOf = (expected: string[]) =>
  createHash("sha256")
    .update(JSON.stringify(expected))
    .digest("hex")
    .slice(0, 12);

const root = process.env.CONTENT_DIR ?? "content";

const choiceSchema = z.strictObject({
  many: z.boolean().default(false),
  options: z.array(z.string().min(1)).min(2).max(optionLetters.length),
  correct: z.array(z.enum(optionLetters)).min(1),
});

const localized = z.record(z.enum(routing.locales), z.string().min(1));

const year = z.number().int().min(2000).max(2100);
const isoDate = z.iso.date();
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const md = z.string().min(1);
const link = z.strictObject({ title: z.string().min(1), url: z.url() });
const linkKey = z.string().regex(/^[a-z][a-zA-Z]*$/);
const ref = z.union([
  z.strictObject({ cycle: year, section: z.string().min(1).optional() }),
  z.strictObject({ link: linkKey }),
]);
const accredited = z.strictObject({ url: z.url(), accreditation: year });
const score = z.number().min(0);
const bound = z.union([
  z.strictObject({ over: score }),
  z.strictObject({ atLeast: score }),
]);
const pointRange = z.strictObject({
  min: z.number().int().nonnegative(),
  max: z.number().int().positive(),
});
const count = z.number().int().nonnegative().nullable();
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

const renders = (cache: Context["cache"], sources: string[], origin: string) =>
  cache(sources, (list) =>
    Promise.all(list.map((source) => renderMarkdown(source, origin))).then(
      () => true,
    ),
  );

const pairOf = (path: string) => {
  const [faculty = "", name = ""] = path.split("/");
  return { faculty, name };
};

const withIds = <T extends { _meta: { path: string } }>(files: T[]) =>
  files.map((file) => ({ ...file, id: file._meta.path }));

const paperExams = <
  T extends {
    faculty: string;
    title: string;
    order: number;
    _meta: { path: string };
  },
>(
  exams: T[],
  faculties: { short: string; _meta: { path: string } }[],
) =>
  withIds(exams).map((exam) => ({
    ...exam,
    facultyShort:
      faculties.find((f) => f._meta.path === exam.faculty)?.short ?? "",
  }));

const examList = z.array(z.string()).min(1).optional();

const namesOf = (files: { _meta: { path: string } }[], faculty: string) =>
  files
    .map((file) => pairOf(file._meta.path))
    .filter((file) => file.faculty === faculty)
    .map((file) => file.name);

const topics = defineCollection({
  name: "topics",
  directory: `${root}/topics`,
  include: "*.yaml",
  parser: "yaml",
  schema: z.object({
    name: localized,
    icon: z.union([
      z.object({ text: z.string().min(1).max(3) }),
      z.object({ name: z.enum(iconNames) }),
    ]),
    tone: z.enum(tones),
    keys: z.array(z.enum(symbolNames)).min(1),
    types: z.array(z.string().regex(/^[a-z]+(-[a-z]+)*$/)).min(1),
  }),
  transform: (topic) => ({ ...topic, id: topic._meta.path }),
});

const figuresDirectory = "public/figures";

const pointsToPixels = 4 / 3;

async function publish(svg: string, origin: string) {
  const size = /width='([\d.]+)pt' height='([\d.]+)pt'/.exec(svg);
  if (!size) throw new Error(`${origin}: the figure has no size in pt`);
  const name = `${createHash("sha256").update(svg).digest("hex").slice(0, 16)}.svg`;
  await mkdir(figuresDirectory, { recursive: true });
  await writeFile(path.join(figuresDirectory, name), svg);
  return {
    src: `/figures/${name}`,
    width: Math.round(Number(size[1]) * pointsToPixels),
    height: Math.round(Number(size[2]) * pointsToPixels),
  };
}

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

const tasks = defineCollection({
  name: "tasks",
  directory: `${root}/tasks`,
  include: "*.md",
  schema: z.object({
    content: z.string().min(1),
    topic: z.string(),
    difficulty: z.number().int().min(1).max(5),
    source: z.string().min(1),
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
    { content, answer, check, choice, hints, solution, ...task },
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
    const rendered = (sources: string[], where: string) =>
      cache(sources, (list) =>
        Promise.all(list.map((source) => renderMarkdown(source, where))).then(
          () => true,
        ),
      );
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
    await rendered(
      compact([
        content,
        answer,
        solution,
        ...hints,
        ...(choice?.options ?? []),
      ]),
      origin,
    );
    await rendered(
      compact([
        check && !answer && resultOf(markup),
        choice && choiceResult(choice),
      ]),
      `${origin}: result`,
    );
    for (const [i, c] of markup.entries()) {
      const { prefix, suffix, caption } = labelOf(c, i, markup.length);
      await rendered(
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
});

const taskIds = defineCollection({
  name: "taskIds",
  directory: `${root}/tasks`,
  include: "*.md",
  schema: z.object({ content: z.string(), topic: z.string(), exams: examList }),
  transform: ({ _meta, topic, exams }) => ({ id: _meta.path, topic, exams }),
});

const faculties = defineCollection({
  name: "faculties",
  directory: `${root}/faculties`,
  include: "*.yaml",
  parser: "yaml",
  schema: z.object({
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
  transform: (faculty, { documents }) => {
    const origin = faculty._meta.filePath;
    const id = faculty._meta.path;
    const problem = facultyProblem(id, {
      programs: namesOf(documents(programs), id).length,
      openExams: documents(exams).filter((e) => e.open).length,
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

const admissionYears = defineCollection({
  name: "admissionYears",
  directory: `${root}/admissions`,
  include: "*/*.yaml",
  parser: "yaml",
  schema: z.object({}),
});

function checkFaculty(
  id: string,
  all: { _meta: { path: string } }[],
  origin: string,
) {
  if (!all.some((f) => f._meta.path === id)) {
    throw new Error(`${origin}: unknown faculty "${id}"`);
  }
}

const tests = defineCollection({
  name: "tests",
  directory: `${root}/tests`,
  include: "*.yaml",
  parser: "yaml",
  schema: z.object({
    faculty: z.string(),
    subject: z.enum(["math", "physics", "logic"]),
    answers: z.enum(answerForms),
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

const exams = defineCollection({
  name: "exams",
  directory: `${root}/exams`,
  include: "*.yaml",
  parser: "yaml",
  schema: z.object({
    faculty: z.string(),
    title: z.string().min(1),
    name: z.string().min(1),
    officialName: z.string().min(1).optional(),
    label: z
      .strictObject({ ru: z.string().min(1), en: z.string().min(1) })
      .optional(),
    tone: z.enum(tones).optional(),
    topics: z.array(z.string()).min(1).optional(),
    tests: z.array(z.string()).default([]),
    points: z.number().int().positive(),
    minutes: z.number().int().positive().optional(),
    summary: z.string().min(1).optional(),
    open: z.boolean().default(false),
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
  }),
  transform: async (exam, { documents, cache, collection }) => {
    const origin = exam._meta.filePath;
    const id = exam._meta.path;
    const { faculty } = exam;
    checkFaculty(faculty, documents(faculties), origin);
    if (!id.startsWith(`${faculty}-`)) {
      throw new Error(`${origin}: an exam id starts with "${faculty}-"`);
    }
    const parts = exam.tests.map((testId) => {
      const test = documents(tests).find((t) => t._meta.path === testId);
      if (!test) throw new Error(`${origin}: unknown test "${testId}"`);
      if (test.faculty !== faculty) {
        throw new Error(`${origin}: "${testId}" is not a test of ${faculty}`);
      }
      return test;
    });
    if (uniqBy(parts, (test) => test.answers).length > 1) {
      throw new Error(`${origin}: the tests are not answered in one form`);
    }
    const penalties = parts.map((test) => test.penalty);
    if (uniqWith(penalties, isEqual).length > 1) {
      throw new Error(`${origin}: the tests do not have one penalty`);
    }
    const positions = parts.flatMap((test) => test.positions);
    if (parts.length > 0 && sumBy(positions, (p) => p.points) !== exam.points) {
      throw new Error(`${origin}: the tests do not add up to ${exam.points}`);
    }
    const segment = id.slice(faculty.length + 1);
    const links = documents(faculties).find(
      (f) => f._meta.path === faculty,
    )?.links;
    const misplaced = placesProblem(positions);
    if (misplaced) throw new Error(`${origin}: ${misplaced}`);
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
      minutes: parts.length > 0 ? sumBy(parts, (t) => t.minutes) : exam.minutes,
    };
  },
});

const programs = defineCollection({
  name: "programs",
  directory: `${root}/programs`,
  include: "*/*.md",
  schema: z.object({
    content: z.string(),
    name: z.string().min(1),
    short: z.string().min(1).optional(),
    aliases: z.array(z.string().min(1)).default([]),
    level: z.enum(["academic", "applied"]),
    years: z.number().int().positive(),
    espb: z.number().int().positive().optional(),
    exam: z.string(),
    otherExams: z.array(z.string()).default([]),
    links: z.strictObject({
      page: z.url(),
      plan: accredited.optional(),
      planPdf: z.url().optional(),
      courseBook: accredited.optional(),
    }),
    checked: isoDate.optional(),
    degree: z
      .strictObject({
        title: z.string().min(1),
        abbreviation: z.string().min(1).optional(),
      })
      .optional(),
    department: z.string().min(1).optional(),
    jointDepartments: z.number().int().min(2).optional(),
    plan: z
      .array(
        z.strictObject({
          years: z.array(z.number().int().positive()).min(1),
          subjects: z.array(z.string().min(1)).min(1).optional(),
          text: md.optional(),
        }),
      )
      .default([]),
    planNotes: z.array(md).default([]),
    choice: md.optional(),
    moduleKind: z.enum(["module", "track", "orientation"]).default("module"),
    modulesFrom: z.number().int().positive().optional(),
    beforeModules: z.string().min(1).optional(),
    modules: z
      .array(
        z.strictObject({
          name: z.string().min(1),
          text: md,
          url: z.url().optional(),
        }),
      )
      .default([]),
    similar: z
      .array(
        z.strictObject({
          program: z.string().min(1),
          text: z.string().min(1),
        }),
      )
      .default([]),
    employment: md.optional(),
  }),
  transform: async (program, { documents, cache, collection }) => {
    const origin = program._meta.filePath;
    const { faculty, name: slug } = pairOf(program._meta.path);
    checkFaculty(faculty, documents(faculties), origin);
    const own = withIds(documents(exams)).filter((e) => e.faculty === faculty);
    const foreign = [program.exam, ...program.otherExams].find(
      (id) => !own.some((e) => e.id === id),
    );
    if (foreign) {
      throw new Error(`${origin}: "${foreign}" is not an exam of ${faculty}`);
    }
    const siblings = (await collection.documents())
      .filter((p) => pairOf(p._meta.path).faculty === faculty)
      .map((p) => ({ ...p, slug: pairOf(p._meta.path).name }));
    const problem = programProblem({ ...program, slug }, siblings);
    if (problem) throw new Error(`${origin}: ${problem}`);
    await renders(
      cache,
      compact([
        program.content,
        program.choice,
        program.employment,
        ...program.planNotes,
        ...program.plan.map((item) => item.text),
        ...program.modules.map((m) => m.text),
      ]),
      origin,
    );
    return {
      ...program,
      checked: own.some((e) => e.open && e.id === program.exam)
        ? program.checked
        : undefined,
      id: program._meta.path,
      faculty,
      slug,
      moduleIds: moduleIdsOf(program.modules),
    };
  },
});

const admissions = defineCollection({
  name: "admissions",
  directory: `${root}/admissions`,
  include: "*/*.yaml",
  parser: "yaml",
  schema: z.object({
    konkurs: z.url(),
    statistics: z.url().optional(),
    scoring: z.strictObject({
      school: pointRange,
      exam: pointRange.extend({ factor: score.optional() }),
      section: z.string().min(1).optional(),
      sources: z.array(ref).default([]),
    }),
    thresholds: z.strictObject({
      budget: bound,
      self: bound,
      examMin: score.optional(),
      inKonkurs: z.boolean().default(true),
    }),
    tieBreak: z.enum(["exam"]).optional(),
    wishes: z
      .strictObject({
        max: z.number().int().positive().optional(),
        also: z.record(z.string(), z.array(z.string())),
        ranking: md,
        section: z.string().min(1).optional(),
      })
      .optional(),
    schedule: z
      .strictObject({
        application: z.strictObject({
          from: isoDate,
          to: isoDate,
          until: clock.optional(),
        }),
        exams: z.record(
          z.string(),
          z
            .array(
              z.strictObject({
                date: isoDate,
                from: clock,
                to: clock.optional(),
              }),
            )
            .min(1),
        ),
        finalRankLists: isoDate,
        sources: z.array(ref).default([]),
      })
      .optional(),
    fees: z
      .strictObject({
        foreignTuition: z.number().int().positive().optional(),
        installments: md.optional(),
        affirmative: md.optional(),
      })
      .optional(),
    programs: z.record(
      z.string(),
      z.strictObject({
        budget: count.optional(),
        self: count.optional(),
        tuition: z.number().int().positive().nullable().optional(),
        foreignTuition: z.number().int().positive().optional(),
        cutoff: z
          .strictObject({
            budget: score.nullable(),
            self: score.nullable(),
            missing: z.string().min(1).optional(),
          })
          .optional(),
      }),
    ),
  }),
  transform: async (admission, { documents, cache }) => {
    const origin = admission._meta.filePath;
    const { faculty, name: year } = pairOf(admission._meta.path);
    if (!/^\d{4}$/.test(year)) {
      throw new Error(`${origin}: the file is named after its year`);
    }
    checkFaculty(faculty, documents(faculties), origin);
    const years = namesOf(documents(admissionYears), faculty).map(Number);
    const own = documents(faculties).find((f) => f._meta.path === faculty);
    const problem = admissionProblem(admission, {
      newest: Number(year) === Math.max(...years),
      years,
      links: Object.keys(own?.links ?? {}),
      ownCutoffs: own?.cutoffs !== undefined,
      programs: namesOf(documents(programs), faculty),
      exams: withIds(documents(exams)).filter((e) => e.faculty === faculty),
    });
    if (problem) throw new Error(`${origin}: ${problem}`);
    await renders(
      cache,
      compact([
        admission.wishes?.ranking,
        admission.fees?.installments,
        admission.fees?.affirmative,
      ]),
      origin,
    );
    return {
      ...admission,
      id: admission._meta.path,
      faculty,
      year: Number(year),
    };
  },
});

function weekOf(id: string, origin: string) {
  const week = /^nedelja-(\d{4}-\d{2}-\d{2})$/.exec(id)?.[1];
  if (!week || new Date(`${week}T00:00:00Z`).getUTCDay() !== 1) {
    throw new Error(`${origin}: a weekly variant is named nedelja-<Monday>`);
  }
  return week;
}

const variantFields = {
  test: z.string(),
  original: z.url().optional(),
  taskIds: z.array(z.string()).min(1),
};

const variants = defineCollection({
  name: "variants",
  directory: `${root}/variants`,
  include: "*.yaml",
  parser: "yaml",
  schema: z.discriminatedUnion("kind", [
    z.object({
      ...variantFields,
      kind: z.literal("official"),
      year,
      held: isoDate.optional(),
    }),
    z.object({
      ...variantFields,
      kind: z.literal("curated"),
      title: z.string().min(1),
    }),
    z.object({
      ...variantFields,
      kind: z.literal("weekly"),
      title: z.string().min(1),
      released: z.boolean().default(false),
    }),
  ]),
  transform: (variant, { documents }) => {
    const origin = variant._meta.filePath;
    const id = variant._meta.path;
    const problem = variant.kind === "official" && heldProblem(variant);
    if (problem) throw new Error(`${origin}: ${problem}`);
    const week = variant.kind === "weekly" ? weekOf(id, origin) : undefined;
    const test = documents(tests).find((t) => t._meta.path === variant.test);
    if (!test) throw new Error(`${origin}: unknown test "${variant.test}"`);
    const tasksById = new Map(withIds(documents(tasks)).map((t) => [t.id, t]));
    const examRecords = paperExams(documents(exams), documents(faculties));
    if (variant.taskIds.length !== test.positions.length) {
      throw new Error(`${origin}: expected ${test.positions.length} tasks`);
    }
    if (new Set(variant.taskIds).size !== variant.taskIds.length) {
      throw new Error(`${origin}: a task is listed twice`);
    }
    variant.taskIds.forEach((taskId, i) => {
      const task = tasksById.get(taskId);
      if (!task) throw new Error(`${origin}: unknown task "${taskId}"`);
      if (!servesTest(test.answers, task)) {
        throw new Error(`${origin}: "${taskId}" has no options`);
      }
      if (test.options && task.choice?.options.length !== test.options) {
        throw new Error(`${origin}: "${taskId}" needs ${test.options} options`);
      }
      const foreign = testTaskProblem(variant.test, task, examRecords);
      if (foreign) throw new Error(`${origin}: ${foreign}`);
      const misprinted =
        variant.kind === "official" &&
        officialTaskProblem(
          task,
          { test: variant.test, year: variant.year, position: i + 1 },
          examRecords,
        );
      if (misprinted) throw new Error(`${origin}: ${misprinted}`);
      if (week && taskId !== `${id}-${String(i + 1).padStart(2, "0")}`) {
        throw new Error(`${origin}: task ${i + 1} is named ${id}-NN`);
      }
      const place = test.positions[i];
      const misplaced = place && placeProblem(place, task);
      if (misplaced) throw new Error(`${origin}: "${taskId}" ${misplaced}`);
      if (week && place && "topic" in place && task.difficulty < 3) {
        throw new Error(`${origin}: "${taskId}" is easier than difficulty 3`);
      }
    });
    const title =
      variant.kind === "official" ? String(variant.year) : variant.title;
    return { ...variant, id, title, week };
  },
});

const theoryRoot = `${root}/theory`;

async function theoryImage(url: string, directory: string, origin: string) {
  if (!url.endsWith(".svg"))
    throw new Error(`${origin}: "${url}" is not an svg`);
  const svg = await readFile(path.join(theoryRoot, directory, url), "utf8");
  return [url, await publish(svg, `${origin}: "${url}"`)] as const;
}

const theories = defineCollection({
  name: "theories",
  directory: theoryRoot,
  include: "*/index.md",
  schema: z.object({
    content: z.string().min(1),
    exams: examList,
    sections: z.record(z.string(), z.array(z.string()).min(1)).default({}),
  }),
  transform: async ({ sections: limits, ...theory }, { documents, cache }) => {
    const { content, exams: listed, _meta } = theory;
    const origin = _meta.filePath;
    const topic = _meta.directory;
    if (!documents(topics).some((t) => t._meta.path === topic)) {
      throw new Error(`${origin}: unknown topic "${topic}"`);
    }
    const parts = sections(content);
    const scope = { topic, exams: listed };
    const known = withIds(documents(exams));
    const unfit =
      examsProblem(scope, known) ??
      sectionsProblem(
        limits,
        { ...scope, titles: parts.map((p) => p.title) },
        known,
      );
    if (unfit) throw new Error(`${origin}: ${unfit}`);
    await cache(content, (source) =>
      renderMarkdown(source, origin, theoryMarkdown).then(() => true),
    );
    if (uniqBy(parts, (p) => p.id).length !== parts.length) {
      throw new Error(`${origin}: section titles must differ`);
    }
    const files = await Promise.all(
      images(content).map((url) => theoryImage(url, topic, origin)),
    );
    return {
      ...theory,
      topic,
      sections: parts.map((p) => ({ ...p, exams: limits[p.title] })),
      images: Object.fromEntries(files),
    };
  },
});

const methodParts = (path: string) => {
  const [topic = "", , slug = ""] = path.split("/");
  return { topic, slug };
};

const methods = defineCollection({
  name: "methods",
  directory: theoryRoot,
  include: "*/methods/*.md",
  schema: z.object({
    name: z.string().min(1),
    when: z.string().min(1),
    order: z.number().int(),
    exams: examList,
    content: z.string().min(1),
  }),
  transform: async (method, { documents, cache }) => {
    const origin = method._meta.filePath;
    const { topic, slug } = methodParts(method._meta.path);
    const theory = documents(theories).find((t) => t._meta.directory === topic);
    if (!theory) throw new Error(`${origin}: no theory for topic "${topic}"`);
    const unfit =
      examsProblem({ ...method, topic }, withIds(documents(exams))) ??
      methodProblem(method, theory);
    if (unfit) throw new Error(`${origin}: ${unfit}`);
    await cache([method.name, method.when], (sources) =>
      Promise.all(sources.map((s) => renderMarkdown(s, origin))).then(
        () => true,
      ),
    );
    await cache(method.content, (source) =>
      renderMarkdown(source, origin, theoryMarkdown).then(() => true),
    );
    return {
      ...method,
      plainName: headline(method.name),
      topic,
      slug,
      exams: method.exams ?? theory.exams,
    };
  },
});

const theoryIds = defineCollection({
  name: "theoryIds",
  directory: theoryRoot,
  include: "*/index.md",
  schema: z.object({ content: z.string(), exams: examList }),
  transform: ({ _meta, exams }) => ({ id: _meta.directory, exams }),
});

const methodSlugs = defineCollection({
  name: "methodSlugs",
  directory: theoryRoot,
  include: "*/methods/*.md",
  schema: z.object({ content: z.string(), exams: examList }),
  transform: ({ _meta, exams }) => ({ ...methodParts(_meta.path), exams }),
});

export default defineConfig({
  content: [
    topics,
    tasks,
    taskIds,
    faculties,
    admissionYears,
    tests,
    exams,
    programs,
    admissions,
    variants,
    theories,
    methods,
    theoryIds,
    methodSlugs,
  ],
});
