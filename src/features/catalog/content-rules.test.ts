import { describe, expect, it } from "vitest";
import type { Choice } from "./answer/choice";
import {
  type ExamContext,
  type ExamRecord,
  examProblem,
  examsProblem,
  facultyProblem,
  methodProblem,
  officialTaskProblem,
  paperProblem,
  placeProblem,
  placesProblem,
  sectionsProblem,
  sourceProblem,
  taskProblem,
  testTaskProblem,
  weekOf,
} from "./content-rules";

describe("facultyProblem", () => {
  const filled = { programs: 1, opened: true, openExams: 1 };

  it("accepts a lower-case id", () => {
    expect(facultyProblem("etf", filled)).toBeUndefined();
  });

  it.each(["Etf", "e-tf"])("rejects %s", (id) => {
    expect(facultyProblem(id, filled)).toMatch(/lower-case/);
  });

  it.each(["ru", "api", "tasks", "training", "exams", "prep"])(
    "rejects the reserved %s",
    (id) => {
      expect(facultyProblem(id, filled)).toMatch(/reserved/);
    },
  );

  it("rejects a faculty without programmes", () => {
    expect(facultyProblem("etf", { ...filled, programs: 0 })).toMatch(
      /no programmes/,
    );
  });

  it("accepts a faculty without programmes until its exam opens", () => {
    expect(
      facultyProblem("fon", { ...filled, programs: 0, opened: false }),
    ).toBeUndefined();
  });

  it("rejects content without an open exam", () => {
    expect(facultyProblem("etf", { ...filled, openExams: 0 })).toMatch(
      /no exam is open/,
    );
  });
});

const open: ExamRecord = {
  id: "uni-m1",
  faculty: "uni",
  segment: "m1",
  title: "M1",
  order: 1,
  test: "uni-math",
  topics: ["algebra"],
  open: true,
  planned: false,
  label: { ru: "Математика", en: "Mathematics" },
  sampleTasks: ["task-1", "task-1b", "task-1c"],
  about: {
    rulesSources: [{ link: "rules" }],
    exemption: { sources: [{ cycle: 2026 }] },
  },
};

const closed: ExamRecord = {
  id: "uni-m2",
  faculty: "uni",
  segment: "m2",
  title: "M2",
  order: 2,
  open: false,
  planned: false,
  summary: "Opis",
};

const tasks = new Map([
  ["task-1", { topic: "algebra" }],
  ["task-1b", { topic: "algebra" }],
  ["task-1c", { topic: "algebra" }],
  ["task-2", { topic: "geometry" }],
  ["task-3", { topic: "algebra", exams: ["uni-m2"] }],
]);

const context: ExamContext = {
  exams: [open, closed],
  links: ["rules"],
  years: [2025, 2026],
  bankTopics: ["algebra", "geometry"],
  placeTopics: ["algebra"],
  taskOf: (id) => tasks.get(id),
};

describe("examProblem", () => {
  it.each([open, closed])("accepts $id", (exam) => {
    expect(examProblem(exam, context)).toBeUndefined();
  });

  it("accepts a planned exam", () => {
    const planned = { ...closed, planned: true, label: open.label };
    expect(examProblem(planned, context)).toBeUndefined();
  });

  it("accepts a sample task of a topic the exam lists", () => {
    const listed = { ...open, topics: ["geometry", "algebra"] };
    expect(
      examProblem(
        { ...listed, sampleTasks: ["task-2", "task-1", "task-1b"] },
        context,
      ),
    ).toBeUndefined();
  });

  it.each<[string, ExamRecord, RegExp]>([
    ["a reserved segment", { ...closed, segment: "about" }, /address/],
    ["a segment with a dash", { ...closed, segment: "m-2" }, /address/],
    ["a repeated title", { ...closed, title: "M1" }, /same title/],
    ["a repeated order", { ...closed, order: 1 }, /same title or order/],
    ["minutes beside a test", { ...open, minutes: 240 }, /takes its minutes/],
    ["a summary beside a test", { ...open, summary: "Opis" }, /no summary/],
    [
      "no test and no summary",
      { ...closed, summary: undefined },
      /needs a summary/,
    ],
    [
      "an open exam without a test",
      { ...closed, open: true, label: {} },
      /without a test is closed/,
    ],
    [
      "an exam without a test with an about page",
      { ...closed, about: open.about },
      /without a test is closed/,
    ],
    [
      "a test without topics",
      { ...open, topics: undefined },
      /lists its topics/,
    ],
    [
      "a topic the bank lacks",
      { ...open, topics: ["algebra", "physics"] },
      /unknown topic "physics"/,
    ],
    [
      "a repeated topic",
      { ...open, topics: ["algebra", "geometry", "algebra"] },
      /"algebra" is listed twice/,
    ],
    [
      "topics without the topic of a place",
      { ...open, topics: ["geometry"] },
      /miss "algebra"/,
    ],
    [
      "an open exam without a label",
      { ...open, label: undefined },
      /needs a label/,
    ],
    ["a planned exam without a label", { ...closed, planned: true }, /label/],
    ["an open planned exam", { ...open, planned: true }, /not planned/],
    [
      "a link the faculty lacks",
      { ...open, about: { rulesSources: [{ link: "faq" }] } },
      /no link "faq"/,
    ],
    [
      "a year without admissions",
      { ...open, about: { rulesSources: [{ cycle: 2027 }] } },
      /no admissions for 2027/,
    ],
    [
      "a sample task of another topic",
      { ...open, sampleTasks: ["task-1", "task-2", "task-1b"] },
      /not a task of the exam/,
    ],
    [
      "a sample task of another exam",
      { ...open, sampleTasks: ["task-1", "task-1b", "task-3"] },
      /not a task of the exam/,
    ],
    [
      "a sample task that does not exist",
      { ...open, sampleTasks: ["task-1", "task-1b", "nema"] },
      /unknown task "nema"/,
    ],
  ])("rejects %s", (_, exam, message) => {
    expect(examProblem(exam, context)).toMatch(message);
  });
});

const known = [open, { ...closed, test: "uni-logic" }];

describe("examsProblem", () => {
  it.each([
    { topic: "geometry" },
    { topic: "algebra", exams: ["uni-m1"] },
    { topic: "algebra", exams: ["uni-m1", "uni-m2"] },
    { topic: "geometry", exams: ["uni-m2"] },
  ])("accepts %j", (content) => {
    expect(examsProblem(content, known)).toBeUndefined();
  });

  it("rejects an unknown exam", () => {
    const content = { topic: "algebra", exams: ["uni-m1", "uni-m9"] };
    expect(examsProblem(content, known)).toMatch(/unknown exam "uni-m9"/);
  });

  it("rejects an exam without the topic", () => {
    const content = { topic: "geometry", exams: ["uni-m1"] };
    expect(examsProblem(content, known)).toMatch(
      /"uni-m1" has no topic "geometry"/,
    );
  });
});

describe("methodProblem", () => {
  it("accepts a method for some exams of its theory", () => {
    const method = { exams: ["uni-m1"] };
    expect(methodProblem(method, {})).toBeUndefined();
    expect(methodProblem({}, method)).toBeUndefined();
    expect(
      methodProblem(method, { exams: ["uni-m1", "uni-m2"] }),
    ).toBeUndefined();
  });

  it("rejects a method for an exam that its theory is not for", () => {
    expect(
      methodProblem({ exams: ["uni-m1", "uni-m2"] }, { exams: ["uni-m1"] }),
    ).toMatch(/not for "uni-m2"/);
  });
});

describe("sectionsProblem", () => {
  const theory = { topic: "algebra", titles: ["Uvod", "Grafik"] };

  it("accepts a section for some exams", () => {
    expect(sectionsProblem({}, theory, known)).toBeUndefined();
    expect(
      sectionsProblem({ Grafik: ["uni-m1"] }, theory, known),
    ).toBeUndefined();
    const own = { ...theory, titles: ["Uvod"], exams: ["uni-m1"] };
    expect(sectionsProblem({ Uvod: ["uni-m1"] }, own, known)).toBeUndefined();
  });

  it.each([
    [{ Integral: ["uni-m1"] }, theory, /no section "Integral"/],
    [{ Grafik: ["uni-m9"] }, theory, /"Grafik": unknown exam "uni-m9"/],
    [
      { Grafik: ["uni-m1"] },
      { ...theory, exams: ["uni-m2"] },
      /"Grafik": the theory of the topic is not for "uni-m1"/,
    ],
    [
      { Uvod: ["uni-m1"], Grafik: ["uni-m1"] },
      theory,
      /no section is for "uni-m2"/,
    ],
  ])("rejects %j", (limits, theory, message) => {
    expect(sectionsProblem(limits, theory, known)).toMatch(message);
  });
});

describe("testTaskProblem", () => {
  const task = { id: "task-1", topic: "algebra" };

  it("accepts a task that every exam of the test has", () => {
    expect(testTaskProblem("uni-math", task, known)).toBeUndefined();
    const named = { ...task, exams: ["uni-m2"] };
    expect(testTaskProblem("uni-logic", named, known)).toBeUndefined();
  });

  it.each([
    ["for another exam", { ...task, exams: ["uni-m2"] }],
    ["of a topic the exam lacks", { ...task, topic: "geometry" }],
  ])("rejects a task %s", (_, other) => {
    expect(testTaskProblem("uni-math", other, known)).toMatch(
      /"task-1" is not a task of "uni-m1"/,
    );
  });
});

describe("taskProblem", () => {
  const answer = "$x=2$";
  const check = [{ expected: "2" }];
  const choice: Choice = {
    many: false,
    options: ["$1$", "$2$"],
    correct: ["B"],
  };

  it.each([
    { check },
    { check, answer },
    { choice },
    { check, choice },
    { check, choice, answer },
  ])("accepts %j", (task) => {
    expect(taskProblem(task)).toBeUndefined();
  });

  it.each([
    [{}, /by check, by choice or both/],
    [{ answer }, /by check, by choice or both/],
    [{ choice, answer }, /shows its correct options/],
    [
      { check, choice: { ...choice, correct: ["C" as const] } },
      /choice: "C" is not an option/,
    ],
  ])("rejects %j", (task, message) => {
    expect(taskProblem(task)).toMatch(message);
  });
});

describe("placesProblem", () => {
  const ranked = (...places: number[][]) =>
    places.map((difficulty) => ({ difficulty }));

  it.each([
    { places: [{ topic: "algebra" }, { topic: "geometry" }] },
    { places: ranked([1], [1, 2], [2, 3], [3], [4, 5]) },
    { places: ranked([1, 2, 3, 4, 5], [1, 2, 3, 4, 5]) },
  ])("accepts $places", ({ places }) => {
    expect(placesProblem(places)).toBeUndefined();
  });

  it.each([
    [[{ topic: "algebra" }, ...ranked([1])], /every place has a topic or none/],
    [ranked([1, 3]), /one by one/],
    [ranked([2, 1]), /one by one/],
    [ranked([2], [1]), /easy to hard/],
    [ranked([1, 2, 3], [1, 2]), /easy to hard/],
  ])("rejects %j", (places, message) => {
    expect(placesProblem(places)).toMatch(message);
  });
});

describe("placeProblem", () => {
  const task = { difficulty: 3 };

  it("takes any task on a place with a topic", () => {
    expect(placeProblem({ topic: "geometry" }, task)).toBeUndefined();
  });

  it("takes a task of the place's difficulty", () => {
    expect(placeProblem({ difficulty: [3, 4] }, task)).toBeUndefined();
    expect(placeProblem({ difficulty: [1, 2] }, task)).toBe(
      "is not of difficulty 1 or 2",
    );
  });
});

describe("paperProblem", () => {
  it.each([{ year: 2025, held: "2025-07-01" }, { year: 2025 }])(
    "accepts %j",
    (paper) => {
      expect(paperProblem(paper, [])).toBeUndefined();
    },
  );

  it("rejects a date outside the year of the paper", () => {
    expect(paperProblem({ year: 2024, held: "2025-07-01" }, [])).toMatch(
      /not in 2024/,
    );
  });
});

describe("paperProblem in a year with several papers", () => {
  const others = [
    { id: "main", year: 2025 },
    { id: "second", year: 2025, sitting: 2 },
    { id: "mock", year: 2025, mock: 1 },
  ];

  it("accepts a new round", () => {
    expect(paperProblem({ year: 2025, mock: 2 }, others)).toBeUndefined();
    expect(paperProblem({ year: 2026, sitting: 2 }, others)).toBeUndefined();
  });

  it.each([
    [{ year: 2025 }, "main"],
    [{ year: 2025, sitting: 2 }, "second"],
    [{ year: 2025, mock: 1 }, "mock"],
  ])("rejects %j, which is there already", (paper, id) => {
    expect(paperProblem(paper, others)).toContain(`"${id}"`);
  });

  it("rejects a mock of a sitting", () => {
    expect(paperProblem({ year: 2025, sitting: 3, mock: 3 }, others)).toMatch(
      /either/,
    );
  });
});

describe("weekOf", () => {
  it.each(["nedelja-2026-12-28", "nedelja-2026-12-28-uni-math"])(
    "reads the week of %s",
    (id) => {
      expect(weekOf(id, "uni-math")).toBe("2026-12-28");
    },
  );

  it.each([
    ["the ending of another test", "nedelja-2026-12-28-uni-logic"],
    ["an empty ending", "nedelja-2026-12-28-"],
    ["a Tuesday", "nedelja-2026-12-29"],
    ["an impossible date", "nedelja-2026-13-28"],
    ["another name", "uni-math-1"],
  ])("rejects %s", (_, id) => {
    expect(weekOf(id, "uni-math")).toBeUndefined();
  });
});

const paperExams = [
  {
    id: "ftn-p1",
    facultyShort: "FTN",
    title: "P1",
    order: 1,
    test: "ftn-math",
  },
  {
    id: "ftn-p3",
    facultyShort: "FTN",
    title: "P3",
    order: 3,
    test: "ftn-logic",
  },
];

describe("sourceProblem", () => {
  it.each([
    "Do indeksa",
    "FTN prijemni 2025, zadatak 3",
    "FTN P3 prijemni 2025, zadatak 3",
  ])("accepts %s", (source) => {
    expect(sourceProblem(source, paperExams)).toBeUndefined();
  });

  it.each([
    "do indeksa",
    "FTN prijemi 2025, zadatak 3",
    "FTN prijemni 2025, zadatak 3 i 4",
  ])("rejects the misspelled %s", (source) => {
    expect(sourceProblem(source, paperExams)).toMatch(/is neither/);
  });

  it.each(["XYZ prijemni 2025, zadatak 3", "FTN P9 prijemni 2025, zadatak 3"])(
    "rejects %s, a paper of an unknown exam",
    (source) => {
      expect(sourceProblem(source, paperExams)).toMatch(/names no exam/);
    },
  );
});

describe("officialTaskProblem", () => {
  const place = { test: "ftn-math", year: 2025, position: 3 };
  const problemOf = (source: string) =>
    officialTaskProblem({ id: "log-001", source }, place, paperExams);

  it.each(["Do indeksa", "FTN prijemni 2025, zadatak 3"])(
    "accepts %s",
    (source) => {
      expect(problemOf(source)).toBeUndefined();
    },
  );

  it.each([
    "FTN prijemni 2024, zadatak 3",
    "FTN prijemni 2025, zadatak 4",
    "FTN prijemni 2025, 2. rok, zadatak 3",
    "FTN prijemni 2025, 1. probni, zadatak 3",
  ])("rejects %s, a task of another paper or position", (source) => {
    expect(problemOf(source)).toMatch(/not task 3 of this paper/);
  });

  it("accepts a task of the same sitting", () => {
    const source = "FTN prijemni 2025, 2. rok, zadatak 3";
    const second = { ...place, sitting: 2 };
    expect(
      officialTaskProblem({ id: "log-001", source }, second, paperExams),
    ).toBeUndefined();
  });

  it("rejects a task of another exam", () => {
    expect(problemOf("FTN P3 prijemni 2025, zadatak 3")).toMatch(
      /another exam/,
    );
  });
});
