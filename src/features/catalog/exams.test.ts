import type { allExams } from "content-collections";
import { range } from "es-toolkit";
import { createTranslator } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/sr-Latn.json";
import {
  aboutExam,
  examGroups,
  examHeading,
  examLabel,
  examNames,
  examOf,
  examPathSchema,
  firstOpenExam,
  listedExams,
  pointsUnit,
  siteNames,
} from "./exams";

type Exam = (typeof allExams)[number];

async function withExams(edit: (exam: Exam) => Exam[]) {
  vi.resetModules();
  vi.doMock("content-collections", async (importOriginal) => {
    const content =
      await importOriginal<typeof import("content-collections")>();
    const [exam] = content.allExams;
    return { ...content, allExams: exam ? edit(exam) : [] };
  });
  return import("./exams");
}

describe("firstOpenExam", () => {
  afterEach(() => {
    vi.doUnmock("content-collections");
  });

  it("gives the first open exam", () => {
    expect(firstOpenExam()).toBe("ftn-p1");
  });

  it("skips closed exams and takes the lowest order", async () => {
    const exams = await withExams((exam) => [
      { ...exam, id: "late", open: true, order: 3 },
      { ...exam, id: "closed", open: false, order: 0 },
      { ...exam, id: "early", open: true, order: 2 },
    ]);
    expect(exams.firstOpenExam()).toBe("early");
  });

  it("fails when no exam is open", async () => {
    const exams = await withExams((exam) => [{ ...exam, open: false }]);
    expect(() => exams.firstOpenExam()).toThrow("no exam is open");
  });
});

describe("examOf", () => {
  it("fails on an exam that does not exist", () => {
    expect(() => examOf("nema-ispita")).toThrow("nema-ispita");
  });

  it("has no topics when its record lists none", () => {
    expect(examOf("ftn-p3").topics).toEqual([]);
  });

  it("lists the topics of the positions first", () => {
    const { positions, placeTopics, topics } = examOf("ftn-p1");
    expect(placeTopics).toHaveLength(positions.length);
    expect(topics.slice(0, positions.length)).toEqual(placeTopics);
  });

  it("gives every position topic its number", () => {
    const { numberOf, placeTopics } = examOf("ftn-p1");
    expect(placeTopics.map(numberOf)).toEqual(range(1, placeTopics.length + 1));
  });

  it("has no number for a topic outside the exam", () => {
    const { numberOf } = examOf("ftn-p1");
    expect(numberOf("sequences")).toBeNull();
    expect(numberOf("")).toBeNull();
  });
});

describe("aboutExam", () => {
  it("gives an exam with its details and its test", () => {
    expect(aboutExam("ftn-p1")).toMatchObject({
      id: "ftn-p1",
      about: { grading: "method" },
      test: { answers: "written" },
    });
  });

  it("gives nothing for an exam without details", () => {
    expect(aboutExam("ftn-p3")).toBeUndefined();
  });
});

describe("examPathSchema", () => {
  it("gives the exam at the path", () => {
    expect(examPathSchema.parse("/ftn/p1")).toBe("ftn-p1");
  });

  it.each(["/nema/p1", "/ftn/p3", ""])("rejects the path %j", (path) => {
    expect(examPathSchema.safeParse(path).success).toBe(false);
  });
});

describe("pointsUnit", () => {
  const t = createTranslator({ locale: "sr-Latn", messages });
  const b = (chunks: string) => chunks;

  const sentences = (examId: string) => {
    const unit = pointsUnit(examId);
    const scoring = { scoring: "whole", unit };
    const rules = { by: "share", share: 0.2, points: "", blank: "x", unit };
    const blank = { count: 2, minus: "−1", cost: 1, unit, b };
    const weekly = { tasks: 4, hours: 1, points: 20, days: 3, unit };
    return [
      t("Test.meta", { number: 1, points: 3, topic: "Logaritmi", unit }),
      t.markup("Test.finishBlank", blank),
      t("Choice.noPoints", { unit }),
      t("Choice.scoring", scoring),
      t("Choice.scoring", { ...scoring, scoring: "proportional" }),
      t("Review.outOf", { max: 20, unit }),
      t("Review.rules", rules),
      t("Solutions.points", { points: 1, unit }),
      t("Home.weeklyMeta", weekly),
      t("Variants.points", { unit }),
    ];
  };

  it.each([
    [
      "etf-math",
      [
        "Zadatak 1 · 3 poena · Logaritmi",
        "svaki nosi −1 poen.",
        "0 poena",
        "poeni samo kad",
        "poeni srazmerno",
        "od 20 poena",
        "sve poene zadatka. Netačan oduzima 20% poena zadatka",
        "1 poen",
        "· 20 poena ·",
        "Poeni",
      ],
      /bod/i,
    ],
    [
      "ftn-p1",
      [
        "Zadatak 1 · 3 boda · Logaritmi",
        "svaki nosi −1 bod.",
        "0 bodova",
        "bodovi samo kad",
        "bodovi srazmerno",
        "od 20 bodova",
        "sve bodove zadatka. Netačan oduzima 20% bodova zadatka",
        "1 bod",
        "· 20 bodova ·",
        "Bodovi",
      ],
      /poen/i,
    ],
  ])("names the points of %s", (examId, expected, other) => {
    const texts = sentences(examId);
    expect(texts).toEqual(
      expected.map((text) => expect.stringContaining(text)),
    );
    expect(texts.join()).not.toMatch(other);
  });
});

describe("examLabel", () => {
  it("names an exam in the locale and falls back to its own name", () => {
    const exam = examOf("ftn-p1");
    expect(examLabel(exam, "ru")).toBe("Математика");
    expect(examLabel(exam, "sr-Latn")).toBe("Matematika");
  });
});

describe("examNames", () => {
  afterEach(() => {
    vi.doUnmock("content-collections");
  });

  it("calls an exam by its code", () => {
    expect(examNames("ftn-p1", "ru")).toEqual({
      faculty: "FTN",
      city: "Нови-Сад",
      inCity: "Нови-Сад",
      exam: "P1",
      title: "P1",
    });
    expect(examNames("ftn-p1", "sr-Latn").inCity).toBe("Novom Sadu");
    expect(examHeading(examOf("ftn-p1"), "en")).toBe("P1 · Mathematics");
  });

  it("calls an exam without a code by its name", async () => {
    const exams = await withExams((exam) => [
      { ...exam, id: "ftn-p1", title: exam.name, open: true },
    ]);
    const exam = exams.examOf("ftn-p1");
    expect(exams.examNames("ftn-p1", "sr-Latn")).toMatchObject({
      exam: "none",
      title: exam.name,
    });
    expect(exams.examHeading(exam, "sr-Latn")).toBe(exam.name);
  });
});

describe("examGroups", () => {
  it.each([
    ["sr-Latn", ["Novi Sad", "Beograd"]],
    ["ru", ["Нови-Сад", "Белград"]],
    ["en", ["Novi Sad", "Belgrade"]],
  ] as const)("names the city of a faculty in %s", (locale, cities) => {
    expect(examGroups(locale).map((group) => group.city)).toEqual(cities);
  });
});

describe("listedExams", () => {
  afterEach(() => {
    vi.doUnmock("content-collections");
  });

  it("lists the planned exams of a faculty beside its open ones", () => {
    const [ftn] = listedExams("en");
    expect(ftn?.exams).toMatchObject([
      { id: "ftn-p1", planned: false },
      { id: "ftn-p3", planned: true, title: "P3", name: "Exam 3" },
    ]);
    const [open] = examGroups("en");
    expect(open?.exams.map((e) => e.id)).toEqual(["ftn-p1"]);
  });

  it("lists a faculty with planned exams only, but not among the open ones", async () => {
    const exams = await withExams((exam) => [
      { ...exam, faculty: "ftn", open: true },
      {
        ...exam,
        id: "etf-math",
        faculty: "etf",
        open: false,
        planned: true,
      },
    ]);
    const ids = (groups: { id: string }[]) => groups.map((g) => g.id);
    expect(ids(exams.listedExams("ru"))).toEqual(["ftn", "etf"]);
    expect(ids(exams.examGroups("ru"))).toEqual(["ftn"]);
  });

  it("leaves out an exam that is neither open nor planned", async () => {
    const exams = await withExams((exam) => [{ ...exam, open: false }]);
    expect(exams.listedExams("en")).toEqual([]);
  });
});

describe("siteNames", () => {
  afterEach(() => {
    vi.doUnmock("content-collections");
  });

  it("names no faculty once exams of two are open", () => {
    expect(siteNames("sr-Latn").faculty).toBe("none");
  });

  it("names the only faculty with an open exam", async () => {
    const exams = await withExams((exam) => [
      { ...exam, faculty: "ftn", open: true },
      { ...exam, id: "closed", faculty: "etf", open: false },
    ]);
    expect(exams.siteNames("sr-Latn").faculty).toBe("FTN");
    const { faculties } = await import("./faculties");
    expect(faculties.map((f) => f.id)).toEqual(["ftn"]);
  });
});
