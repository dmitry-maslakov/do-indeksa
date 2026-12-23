import { describe, expect, it } from "vitest";
import {
  currentAdmission,
  foreignTuition,
  latestResults,
  missingStatistics,
  programHistory,
  resultYears,
  ruleGroups,
  runs,
  scoringFacts,
} from "./admissions";
import { facultyPrograms } from "./programs";
import { resolveRefs } from "./sources";

describe("admissions", () => {
  it("takes the newest year and the newest year with results", () => {
    expect(currentAdmission("ftn").year).toBe(2026);
    expect(latestResults("ftn")?.year).toBe(2025);
  });

  it.each([
    ["ftn", "2026-07-01", 2026],
    ["ftn", "2026-06-01", undefined],
    ["etf", "2026-07-01", 2026],
  ])("finds the statistics %s has not published by %s", (id, checked, year) => {
    expect(missingStatistics(id, checked)).toBe(year);
  });

  it.each([
    ["ftn", "none"],
    ["etf", "x3"],
  ])("writes the scoring of %s with the factor %s", (faculty, factor) => {
    expect(scoringFacts(currentAdmission(faculty), (n) => `x${n}`)).toEqual({
      schoolMin: "20",
      schoolMax: "40",
      examMin: "0",
      examMax: "60",
      max: "100",
      factor,
    });
  });

  it("takes the foreign tuition of the programme or of the faculty", () => {
    expect(foreignTuition(currentAdmission("etf"), "er")).toBe(2000);
    expect(foreignTuition(currentAdmission("ftn"), "ra")).toBe(1000);
  });

  it("orders programmes by the Serbian alphabet", () => {
    expect(facultyPrograms("ftn").map((p) => p.slug)).toEqual([
      "geodezija",
      "mehatronika",
      "ra",
      "siit",
    ]);
  });

  it("resolves a konkurs section and a faculty link", () => {
    expect(
      resolveRefs("ftn", [{ cycle: 2026, section: "1" }, { link: "faq" }]),
    ).toEqual([
      {
        kind: "cycle",
        year: 2026,
        section: "1",
        url: "https://example.com/konkurs.pdf",
      },
      { kind: "link", title: "Pitanja", url: "https://example.com/" },
    ]);
  });

  it("groups equal consecutive values into runs", () => {
    expect(
      runs([
        { year: 2026, value: 140 },
        { year: 2025, value: 140 },
        { year: 2024, value: 120 },
        { year: 2023, value: 140 },
      ]),
    ).toEqual([
      { value: 140, years: [2026, 2025] },
      { value: 120, years: [2024] },
      { value: 140, years: [2023] },
    ]);
  });

  it("collects a programme's rows newest first", () => {
    const history = programHistory("ftn", "ra");
    expect(history.map((y) => [y.year, y.tuition])).toEqual([
      [2026, 100000],
      [2025, 90000],
    ]);
    expect(resultYears(history).map((y) => [y.year, y.cutoff])).toEqual([
      [2025, { budget: 70, self: null }],
    ]);
    expect(resultYears(programHistory("ftn", "nema-smera"))).toEqual([]);
  });

  it("groups the years by their thresholds", () => {
    expect(ruleGroups("ftn").map((g) => g.years)).toEqual([[2026], [2025]]);
  });
});
