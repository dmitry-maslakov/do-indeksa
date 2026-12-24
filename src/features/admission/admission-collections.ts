import { defineCollection } from "@content-collections/core";
import { compact } from "es-toolkit";
import { z } from "zod";
import {
  admissionYears,
  exams,
  faculties,
} from "@/features/catalog/catalog-collections";
import {
  checkFaculty,
  isoDate,
  md,
  namesOf,
  pairOf,
  ref,
  renders,
  root,
  withIds,
  year,
} from "@/features/catalog/content-build";
import { slugOf } from "@/lib/text";
import { admissionProblem } from "./admission-rules";
import { programProblem } from "./program-rules";

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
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
export const programs = defineCollection({
  name: "programs",
  directory: `${root}/programs`,
  include: "*/*.md",
  schema: z.strictObject({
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
      modules: program.modules.map((m) => ({ ...m, id: slugOf(m.name) })),
    };
  },
});

export const admissions = defineCollection({
  name: "admissions",
  directory: `${root}/admissions`,
  include: "*/*.yaml",
  parser: "yaml",
  schema: z.strictObject({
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
