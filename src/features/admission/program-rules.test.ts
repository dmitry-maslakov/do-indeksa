import { describe, expect, it } from "vitest";
import { type ProgramRecord, programProblem } from "./program-rules";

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
      { ...checked, modules: [{ name: "Admission" }] },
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
      { ...checked, modules: [{ name: "Similar" }] },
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
