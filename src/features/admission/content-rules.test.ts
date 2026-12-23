import { describe, expect, it } from "vitest";
import {
  type AdmissionContext,
  type AdmissionRecord,
  admissionProblem,
  type ProgramRecord,
  programProblem,
  sharedSubjects,
} from "./content-rules";

const checked: ProgramRecord = {
  slug: "ra",
  content: "Opis.",
  name: "Računarstvo",
  aliases: ["RA"],
  level: "academic",
  years: 4,
  espb: 240,
  exam: "uni-m1",
  otherExams: [],
  links: { plan: {} },
  checked: "2026-01-01",
  degree: {},
  department: "Departman",
  plan: [
    { years: [1, 2], subjects: ["Algebra"] },
    { years: [3, 4], text: "Opis." },
  ],
  choice: "Opis.",
  modulesFrom: 3,
  modules: [{ name: "Modul A" }, { name: "Modul B" }],
  similar: [{ program: "siit" }],
};

const plain: ProgramRecord = {
  slug: "geodezija",
  content: "",
  name: "Geodezija",
  aliases: [],
  level: "applied",
  years: 3,
  exam: "uni-m1",
  otherExams: ["uni-m2"],
  links: {},
  plan: [],
  modules: [],
  similar: [],
};

const siit: ProgramRecord = {
  ...checked,
  slug: "siit",
  name: "Softversko",
  aliases: [],
  plan: [
    { years: [1, 2], subjects: ["Algebra", "Fizika"] },
    { years: [3, 4], text: "Opis." },
  ],
  modulesFrom: undefined,
  modules: [],
  similar: [{ program: "ra" }],
};

describe("sharedSubjects", () => {
  const year = (n: number, subjects: string[]) => ({ years: [n], subjects });
  const text = { years: [3, 4], text: "Opis." };

  it.each([
    [
      "two years on both sides",
      [year(1, ["A", "B"]), year(2, ["C"]), text],
      [{ years: [1, 2], subjects: ["A", "C", "D"] }, text],
      { years: 2, shared: 2, total: 3 },
    ],
    [
      "the first year when the other lists only that",
      [year(1, ["A", "B"]), year(2, ["C"]), text],
      [year(1, ["B"]), { years: [2, 3, 4], text: "Opis." }],
      { years: 1, shared: 1, total: 2 },
    ],
    [
      "nothing when a list spans the third year",
      [year(1, ["A"]), year(2, ["B"]), text],
      [
        { years: [1, 2, 3], subjects: ["A"] },
        { years: [4], text: "Opis." },
      ],
      { years: 0, shared: 0, total: 0 },
    ],
    [
      "nothing before the first list",
      [year(1, ["A"]), year(2, ["B"])],
      [{ years: [1], text: "Opis." }, year(2, ["B"])],
      { years: 0, shared: 0, total: 0 },
    ],
    [
      "no shared names",
      [year(1, ["A"]), year(2, ["B"])],
      [year(1, ["C"]), year(2, ["D"])],
      { years: 2, shared: 0, total: 2 },
    ],
  ])("compares %s", (_, own, other, expected) => {
    expect(sharedSubjects(own, other)).toEqual(expected);
  });
});

describe("programProblem", () => {
  const siblings = [checked, plain, siit];

  it.each([checked, plain, siit])("accepts $slug", (program) => {
    expect(programProblem(program, siblings)).toBeUndefined();
  });

  it.each<[string, ProgramRecord, RegExp]>([
    ["a slug with capitals", { ...plain, slug: "Geo" }, /lower-case words/],
    [
      "a checked programme without an intro",
      { ...checked, content: " " },
      /needs the intro/,
    ],
    [
      "a checked programme without espb",
      { ...checked, espb: undefined },
      /needs espb/,
    ],
    [
      "a checked programme without a plan",
      { ...checked, plan: [] },
      /needs plan/,
    ],
    [
      "a checked programme without a degree",
      { ...checked, degree: undefined },
      /needs degree/,
    ],
    [
      "a checked programme without choice",
      { ...checked, choice: undefined },
      /needs choice/,
    ],
    [
      "a checked programme without links.plan",
      { ...checked, links: {} },
      /needs links\.plan/,
    ],
    [
      "a plan item with subjects and text",
      {
        ...checked,
        plan: [{ years: [1, 2, 3, 4], subjects: ["A"], text: "B" }],
      },
      /either subjects or text/,
    ],
    [
      "a plan that skips a year",
      { ...checked, plan: [{ years: [1, 2, 4], text: "A" }] },
      /covers years 1 to 4/,
    ],
    [
      "a plan out of order",
      {
        ...checked,
        plan: [
          { years: [3, 4], text: "A" },
          { years: [1, 2], text: "B" },
        ],
      },
      /covers years 1 to 4/,
    ],
    [
      "modules without modulesFrom",
      { ...checked, modulesFrom: undefined },
      /come together/,
    ],
    [
      "modulesFrom without modules",
      { ...plain, modulesFrom: 2 },
      /come together/,
    ],
    [
      "modulesFrom in the first year",
      { ...checked, modulesFrom: 1 },
      /between 2 and 4/,
    ],
    [
      "two modules with one id",
      { ...checked, modules: [{ name: "Modul A" }, { name: "modul a" }] },
      /two modules/,
    ],
    [
      "a module named like an anchor",
      { ...checked, modules: [{ name: "Upis" }] },
      /cannot be a module id/,
    ],
    [
      "a repeated name",
      { ...plain, name: "Računarstvo" },
      /another programme is named/,
    ],
    [
      "an alias of another programme",
      { ...plain, aliases: ["RA"] },
      /names another programme/,
    ],
    [
      "a short equal to its alias",
      { ...checked, short: "RA" },
      /names another programme/,
    ],
    [
      "applied studies of 4 years",
      { ...plain, years: 4 },
      /do not last 4 years/,
    ],
    [
      "academic studies of 3 years",
      { ...plain, level: "academic" },
      /do not last 3 years/,
    ],
    [
      "a module named like the similar anchor",
      { ...checked, modules: [{ name: "Slični" }] },
      /cannot be a module id/,
    ],
    [
      "an unknown similar programme",
      { ...checked, similar: [{ program: "nema" }] },
      /not a programme of the faculty/,
    ],
    [
      "itself as similar",
      { ...checked, similar: [{ program: "ra" }] },
      /not similar to itself/,
    ],
    [
      "a similar programme listed twice",
      { ...checked, similar: [{ program: "siit" }, { program: "siit" }] },
      /listed twice/,
    ],
    [
      "a similar programme with nothing to compare",
      { ...checked, similar: [{ program: "geodezija" }] },
      /nothing to compare/,
    ],
    [
      "its own exam among the other exams",
      { ...plain, otherExams: ["uni-m1"] },
      /listed twice/,
    ],
    [
      "a name of the years before modules it does not have",
      { ...siit, beforeModules: "Zajednička godina" },
      /needs modules/,
    ],
    [
      "joint departments without a home",
      { ...plain, jointDepartments: 2 },
      /home department/,
    ],
  ])("rejects %s", (_, program, message) => {
    expect(programProblem(program, siblings)).toMatch(message);
  });
});

const older: AdmissionRecord = {
  statistics: "https://example.com/",
  scoring: { school: { min: 20, max: 40 }, exam: { min: 0, max: 60 } },
  thresholds: { budget: { over: 50 }, self: { atLeast: 30 } },
  programs: {
    ra: { budget: 10, self: 5, cutoff: { budget: 70, self: null } },
    geodezija: { cutoff: { budget: null, self: 30 } },
  },
};

const newest: AdmissionRecord = {
  scoring: older.scoring,
  thresholds: older.thresholds,
  wishes: { also: { "uni-m1": ["uni-m2"], "uni-m2": [] } },
  schedule: { exams: { "uni-m1": [{}], "uni-m2": [{}] } },
  fees: {},
  programs: {
    ra: { budget: 10, self: 5, tuition: 1000 },
    geodezija: { budget: 0, self: 5, tuition: 1000 },
  },
};

const admissionContext: AdmissionContext = {
  newest: false,
  programs: ["ra", "geodezija"],
  exams: [
    { id: "uni-m1", points: 60, test: "uni-math" },
    { id: "uni-m2", points: 60 },
  ],
  links: ["rules"],
  years: [2025, 2026],
  ownCutoffs: false,
};

const latest = { ...admissionContext, newest: true };

describe("admissionProblem", () => {
  it("accepts an older year", () => {
    expect(admissionProblem(older, admissionContext)).toBeUndefined();
  });

  it("accepts the newest year", () => {
    expect(admissionProblem(newest, latest)).toBeUndefined();
  });

  it.each([
    ["tuition", { budget: 10, self: 5, tuition: null }],
    ["places", { budget: null, self: null, tuition: 1000 }],
  ])("accepts a newest year with unpublished %s", (_, ra) => {
    const programs = { ...newest.programs, ra };
    expect(admissionProblem({ ...newest, programs }, latest)).toBeUndefined();
  });

  it("multiplies the points of a test by the factor", () => {
    const scoring = {
      ...newest.scoring,
      exam: { min: 0, max: 60, factor: 0.6 },
    };
    const exams = latest.exams.map((e) => ({ ...e, points: 100 }));
    expect(
      admissionProblem({ ...newest, scoring }, { ...latest, exams }),
    ).toBeUndefined();
  });

  it("accepts the reason of a missing cutoff and sources by the faculty's links", () => {
    expect(
      admissionProblem(
        {
          ...older,
          scoring: { ...older.scoring, sources: [{ link: "rules" }] },
          programs: {
            ra: { cutoff: { budget: 70, self: null, missing: "opis" } },
          },
        },
        { ...admissionContext, ownCutoffs: true },
      ),
    ).toBeUndefined();
  });

  it("rejects cutoffs of our own with no reason for a missing one", () => {
    expect(
      admissionProblem(older, { ...admissionContext, ownCutoffs: true }),
    ).toMatch(/its reason/);
  });

  const row = (programs: AdmissionRecord["programs"]) => ({
    ...older,
    programs,
  });

  it.each<[string, AdmissionRecord, RegExp]>([
    [
      "an unknown programme",
      row({ nema: { cutoff: older.programs.ra?.cutoff } }),
      /unknown programme/,
    ],
    [
      "budget without self",
      row({ ra: { budget: 1, cutoff: { budget: null, self: null } } }),
      /come together/,
    ],
    ["a row with nothing", row({ ra: {} }), /places or cutoffs/],
    [
      "places without cutoffs beside statistics",
      row({ ra: { budget: 1, self: 1 } }),
      /exactly when/,
    ],
    [
      "cutoffs without statistics",
      { ...older, statistics: undefined },
      /exactly when/,
    ],
    [
      "a cutoff above the total",
      row({ ra: { cutoff: { budget: 101, self: null } } }),
      /above the total/,
    ],
    [
      "a cutoff at an over threshold",
      row({ ra: { cutoff: { budget: 50, self: null } } }),
      /does not meet/,
    ],
    [
      "a cutoff below an atLeast threshold",
      row({ ra: { cutoff: { budget: null, self: 29.99 } } }),
      /does not meet/,
    ],
    [
      "a reason with no missing cutoff",
      row({ ra: { cutoff: { budget: 70, self: 40, missing: "opis" } } }),
      /reason of a null/,
    ],
    [
      "a reason that ends with a dot",
      row({ ra: { cutoff: { budget: 70, self: null, missing: "opis." } } }),
      /without a dot/,
    ],
    [
      "a foreign tuition of the faculty beside one of a programme",
      {
        ...newest,
        fees: { foreignTuition: 1000 },
        programs: { ra: { ...newest.programs.ra, foreignTuition: 2000 } },
      },
      /not in both/,
    ],
    [
      "scoring with an unknown source",
      {
        ...older,
        scoring: { ...older.scoring, sources: [{ link: "nema" }] },
      },
      /no link "nema"/,
    ],
    [
      "dates with a source from an unknown year",
      { ...older, schedule: { exams: {}, sources: [{ cycle: 2020 }] } },
      /no admissions for 2020/,
    ],
    [
      "school points with min above max",
      { ...older, scoring: { ...older.scoring, school: { min: 50, max: 40 } } },
      /min above max/,
    ],
    [
      "a threshold above the total",
      { ...older, thresholds: { ...older.thresholds, examMin: 120 } },
      /above 100/,
    ],
    [
      "wishes of an unknown exam",
      { ...older, wishes: { also: { "uni-m9": [] } } },
      /not an exam of the faculty/,
    ],
    [
      "an exam that lists itself",
      { ...older, wishes: { also: { "uni-m1": ["uni-m1"] } } },
      /lists itself/,
    ],
    [
      "a date of an unknown exam",
      { ...older, schedule: { exams: { "uni-m9": [{}] } } },
      /not an exam of the faculty/,
    ],
  ])("rejects %s", (_, admission, message) => {
    expect(admissionProblem(admission, admissionContext)).toMatch(message);
  });

  it.each<[string, AdmissionRecord, AdmissionContext, RegExp]>([
    ["no fees", { ...newest, fees: undefined }, latest, /needs fees/],
    [
      "a programme without tuition",
      {
        ...newest,
        programs: { ...newest.programs, ra: { budget: 1, self: 1 } },
      },
      latest,
      /places and tuition of ra/,
    ],
    [
      "an exam without a date",
      { ...newest, schedule: { exams: { "uni-m1": [{}] } } },
      latest,
      /date of uni-m2/,
    ],
    [
      "exam points other than the scoring",
      newest,
      {
        ...latest,
        exams: [
          { id: "uni-m1", points: 50, test: "uni-math" },
          { id: "uni-m2", points: 60 },
        ],
      },
      /50 points, not 60/,
    ],
  ])("rejects a newest year with %s", (_, admission, context, message) => {
    expect(admissionProblem(admission, context)).toMatch(message);
  });
});
