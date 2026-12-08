import { describe, expect, it, vi } from "vitest";
import { searchBank } from "@/features/bank/search";
import { canonicalHref, examOf } from "@/features/catalog/exams";
import { getLearning } from "@/features/progress/student-learning";
import { theoriesOf } from "@/features/theory/theory";
import { inExamOrder } from "@/features/variants/variants";
import sitemap, { generateSitemaps } from "./sitemap";

vi.mock("content-collections", async (importOriginal) => {
  const content = await importOriginal<typeof import("content-collections")>();
  const p1 = content.allExams.find((e) => e.id === "ftn-p1");
  const exam = (segment: string, order: number, topics: string[]) => ({
    ...p1,
    id: `ftn-${segment}`,
    segment,
    path: `/ftn/${segment}`,
    order,
    topics,
    positions: p1?.positions.filter(
      (p) => "topic" in p && topics.includes(p.topic),
    ),
  });
  return {
    ...content,
    allExams: [
      exam("p1", 1, ["trigonometry", "logarithms"]),
      exam("p2", 2, ["logarithms", "combinatorics"]),
      { ...exam("p3", 0, ["complex-numbers"]), open: false },
    ],
  };
});

vi.mock("@/features/progress/attempt-log", () => ({
  getTaskLogs: async () => ({ firstAttempts: [], taskLogs: [] }),
  getActivity: async () => [],
}));

const topicsOf = (filters: Parameters<typeof searchBank>[1]) =>
  new Set(searchBank("ftn-p1", filters).map((t) => t.topic));

async function sitemapPaths() {
  const parts = await Promise.all(
    (await generateSitemaps()).map(({ id }) =>
      sitemap({ id: Promise.resolve(String(id)) }),
    ),
  );
  return parts.flat().map((entry) => new URL(entry.url).pathname);
}

describe("an exam with a list of topics", () => {
  it("has the listed topics in their order", () => {
    expect(examOf("ftn-p1").topics).toEqual(["trigonometry", "logarithms"]);
  });

  it("lists its own tasks in the bank, and another topic's when asked", () => {
    expect(topicsOf({})).toEqual(new Set(["trigonometry", "logarithms"]));
    expect(topicsOf({ q: "eks-001" })).toEqual(new Set());
    expect(topicsOf({ topic: "combinatorics" })).toEqual(
      new Set(["combinatorics"]),
    );
  });

  it("plans over its own topics", async () => {
    const { topics } = await getLearning("student", "ftn-p1");
    expect([...topics.keys()]).toEqual(["trigonometry", "logarithms"]);
  });

  it("lists the theory of its own topics", () => {
    expect(theoriesOf("ftn-p1")).toEqual([]);
  });

  it("puts tasks of other topics last in a test", () => {
    expect(inExamOrder("ftn-p1", ["komb-002", "log-001", "trig-001"])).toEqual([
      "trig-001",
      "log-001",
      "komb-002",
    ]);
  });
});

describe("canonicalHref", () => {
  it("is in the first open exam that has the topic", () => {
    expect(canonicalHref({ topic: "logarithms" }, "/bank/log-001")).toBe(
      "/ftn/p1/bank/log-001",
    );
    expect(canonicalHref({ topic: "combinatorics" }, "/bank/komb-002")).toBe(
      "/ftn/p2/bank/komb-002",
    );
  });

  it("is in the first open exam when none has the topic", () => {
    expect(canonicalHref({ topic: "complex-numbers" }, "/bank/kb-003")).toBe(
      "/ftn/p1/bank/kb-003",
    );
  });
});

describe("the sitemap", () => {
  it("has the own topic lists of every open exam, and a task once", async () => {
    const paths = await sitemapPaths();
    expect(paths.filter((path) => /^\/ftn\/p\d\/bank/.test(path))).toEqual([
      "/ftn/p1/bank",
      "/ftn/p1/bank/topic/logarithms",
      "/ftn/p1/bank/topic/trigonometry",
      "/ftn/p2/bank",
      "/ftn/p2/bank/topic/combinatorics",
      "/ftn/p2/bank/topic/logarithms",
      "/ftn/p2/bank/komb-002",
      "/ftn/p1/bank/log-001",
      "/ftn/p1/bank/log-002",
      "/ftn/p1/bank/trig-001",
    ]);
    expect(paths.filter((path) => path.includes("/theory/"))).toEqual([]);
  });
});
