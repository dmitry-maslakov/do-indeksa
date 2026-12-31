import { describe, expect, it } from "vitest";
import { examSource, paperExam, pastPaper } from "./source";

describe("examSource", () => {
  it("reads the exam year and position", () => {
    expect(examSource("FTN prijemni 2025, zadatak 9")).toEqual({
      faculty: "FTN",
      year: 2025,
      position: 9,
    });
  });

  it.each([
    ["2. rok", { sitting: 2 }],
    ["1. probni", { mock: 1 }],
  ])("reads the round of the paper: %s", (round, expected) => {
    expect(examSource(`FON prijemni 2025, ${round}, zadatak 9`)).toEqual({
      faculty: "FON",
      year: 2025,
      position: 9,
      ...expected,
    });
  });

  it("keeps the title of the exam after the faculty", () => {
    expect(examSource("FTN P3 prijemni 2025, zadatak 9")?.faculty).toBe(
      "FTN P3",
    );
  });

  it.each([
    "Do indeksa",
    "FTN prijemi 2025, zadatak 9",
    "FTN prijemni 2025, zadatak 9 i 10",
    "FTN prijemni 2025, 1. rok, zadatak 9",
    "FTN prijemni 2025, 2. rok, 1. probni, zadatak 9",
  ])("leaves %s without an exam", (source) => {
    expect(examSource(source)).toBeNull();
  });
});

describe("paperExam", () => {
  const exams = [
    { id: "uni-m3", facultyShort: "UNI", title: "Opšti test", order: 3 },
    { id: "uni-m1", facultyShort: "UNI", title: "M1", order: 1 },
    { id: "etf-m1", facultyShort: "ETF", title: "M1", order: 0 },
  ];
  const examOf = (source: string) => {
    const paper = pastPaper(source);
    return paper && paperExam(paper, exams)?.id;
  };

  it("is the first exam of the faculty without a title", () => {
    expect(examOf("UNI prijemni 2025, zadatak 1")).toBe("uni-m1");
  });

  it("is the exam the source names", () => {
    expect(examOf("UNI M1 prijemni 2025, zadatak 1")).toBe("uni-m1");
    expect(examOf("UNI Opšti test prijemni 2025, zadatak 1")).toBe("uni-m3");
  });

  it("is missing for an unknown title", () => {
    expect(examOf("UNI M9 prijemni 2025, zadatak 1")).toBeUndefined();
  });
});
