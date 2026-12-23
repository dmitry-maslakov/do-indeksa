import { describe, expect, it } from "vitest";
import { findTasks } from "./search";

const rank = (t: { number: number | null }) =>
  t.number ?? Number.MAX_SAFE_INTEGER;

const exam = "ftn-p1";

const ids = (filters: Parameters<typeof findTasks>[1]) =>
  findTasks(exam, filters).map((t) => t.id);

describe("findTasks", () => {
  it("lists every task by number, tasks outside the exam last", () => {
    const found = findTasks(exam, {});
    expect(found.length).toBeGreaterThan(0);
    expect(found.map(rank)).toEqual(found.map(rank).sort((a, b) => a - b));
  });

  it("searches without diacritics", () => {
    expect(ids({ q: "JEDNACINU" })).toEqual(ids({ q: "jednačinu" }));
    expect(ids({ q: "jednacinu" }).length).toBeGreaterThan(0);
    expect(ids({ q: "nema-takve-reci" })).toEqual([]);
  });

  it("finds every form of a word", () => {
    expect(ids({ q: "integral" })).toEqual(ids({ q: "integrala" }));
    expect(ids({ q: "logaritam" })).toEqual(["log-001", "log-002"]);
    expect(ids({ q: "jednačina" })).toEqual(ids({ q: "jednačinu" }));
    expect(ids({ q: "jednačina" })).toContain("trig-001");
  });

  it("finds words in any order", () => {
    const found = ids({ q: "jednačina kvadratna" });
    expect(found).toEqual(ids({ q: "kvadratna jednačina" }));
    expect(found).toEqual(expect.arrayContaining(["kv-002", "kv-003"]));
    expect(ids({ q: "jednačina nema-takve-reci" })).toEqual([]);
  });

  it("searches in cyrillic", () => {
    expect(ids({ q: "логаритам" })).toEqual(["log-001", "log-002"]);
    expect(ids({ q: "Једначину" })).toEqual(ids({ q: "jednačinu" }));
  });

  it("searches the names of the topic", () => {
    const topic = ids({ topic: "solid-geometry" });
    expect(topic).toEqual(["ster-001"]);
    for (const q of ["stereometrija", "стереометрия", "solid geometry"])
      expect(ids({ q })).toEqual(topic);
  });

  it("finds formulas, years and task numbers literally", () => {
    expect(ids({ q: "\\log_{2}" })).toEqual(["log-001", "log-002"]);
    expect(ids({ q: "ftn 2024" })).toEqual(["kv-003"]);
    expect(ids({ q: "zadatak 2" })).toEqual(["kv-003"]);
    expect(ids({ q: "zadatak 20" })).toEqual([]);
    expect(ids({ q: "202" })).toEqual([]);
  });

  it("filters by topic, number and level", () => {
    expect(ids({ topic: "logarithms" })).toEqual(["log-001", "log-002"]);
    expect(ids({ number: 3 })).toEqual(["log-001", "log-002"]);
    expect(ids({ level: "hard" })).toEqual(["ster-001"]);
  });

  it("filters by source", () => {
    const exam = ids({ source: "exam" });
    expect(exam).toEqual(["kv-003"]);
    const ours = ids({ source: "ours" });
    expect(exam.length + ours.length).toBe(ids({}).length);
    expect(exam.filter((id) => ours.includes(id))).toEqual([]);
  });

  it("finds a task by its id", () => {
    expect(ids({ q: "eks-002" })).toEqual(["eks-002"]);
    expect(ids({ q: "KB-003" })).toEqual(["kb-003"]);
  });

  it("searches the source", () => {
    expect(ids({ q: "do indeksa" })).toEqual(ids({ source: "ours" }));
  });

  it("combines the text search with the other filters", () => {
    const found = findTasks(exam, {
      q: "jednacinu",
      level: "easy",
      sort: "hard",
    });
    const all = findTasks(exam, { q: "jednacinu", sort: "hard" });
    expect(found.length).toBeGreaterThan(0);
    expect(found).toEqual(all.filter((t) => t.level === "easy"));
  });

  it("sorts easy first by difficulty, then by number", () => {
    const found = findTasks(exam, { sort: "easy" });
    expect(found).toEqual(
      [...found].sort(
        (a, b) => a.difficulty - b.difficulty || rank(a) - rank(b),
      ),
    );
  });

  it("sorts hard first by difficulty, then by number", () => {
    const found = findTasks(exam, { sort: "hard" });
    expect(found).toEqual(
      [...found].sort(
        (a, b) => b.difficulty - a.difficulty || rank(a) - rank(b),
      ),
    );
  });

  it("returns the same tasks in every order", () => {
    const sorted = (sort?: "easy" | "hard") => ids({ sort }).sort();
    expect(sorted("easy")).toEqual(sorted());
    expect(sorted("hard")).toEqual(sorted());
  });

  it("filters by the student's status", () => {
    const statuses = new Map([["log-001", "solved" as const]]);
    const having = (status: "new" | "solved" | "wrong") =>
      findTasks(exam, { status, topic: "logarithms" }, statuses).map(
        (t) => t.id,
      );
    expect(having("solved")).toEqual(["log-001"]);
    expect(having("new")).toEqual(["log-002"]);
    expect(having("wrong")).toEqual([]);
  });

  it("counts every task as new without statuses", () => {
    expect(ids({ status: "new" })).toEqual(ids({}));
    expect(ids({ status: "solved" })).toEqual([]);
  });
});
