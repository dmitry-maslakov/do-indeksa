import { describe, expect, it } from "vitest";
import {
  type AdmissionContext,
  type AdmissionRecord,
  admissionProblem,
} from "./admission-rules";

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
