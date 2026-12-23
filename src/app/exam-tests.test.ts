import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import type { TestRules } from "@/db/columns";
import { getTestAttempts, getTests } from "@/features/tests/finished-tests";
import { testPage } from "@/features/tests/summaries";
import { finishTest } from "@/features/tests/test-sessions";
import {
  examPapers,
  getVariant,
  variantsOf,
} from "@/features/variants/variants";
import { weeklyVariant } from "@/features/variants/weekly";
import proxy from "@/proxy";
import { generateStaticParams as testPagesOf } from "./[locale]/(app)/[faculty]/[exam]/(exam)/variants/[id]/page";
import { generateStaticParams as solutionPagesOf } from "./[locale]/(app)/[faculty]/[exam]/(site)/variants/[id]/solutions/page";
import sitemap, { generateSitemaps } from "./sitemap";

const first = "ftn-p1";
const second = "ftn-p2";
const bare = "ftn-p4";

const stored = vi.hoisted(() => ({ rows: [] as object[] }));

vi.mock("content-collections", async (importOriginal) => {
  const content = await importOriginal<typeof import("content-collections")>();
  const p1 = content.allExams.find((e) => e.id === "ftn-p1");
  const test = content.allTests.find((t) => t.id === "ftn-math");
  const variant = content.allVariants.find((v) => v.test === "ftn-math");
  const exam = (segment: string, order: number, testId?: string) => ({
    ...p1,
    id: `ftn-${segment}`,
    segment,
    path: `/ftn/${segment}`,
    order,
    test: testId,
    positions: p1?.positions.map((p) => ({ ...p, points: 3, minutes: 10 })),
  });
  return {
    ...content,
    allExams: [
      p1,
      exam("p2", 2, "short-math"),
      exam("p4", 4, "bare-math"),
      { ...exam("p5", 5, p1?.test), open: false },
    ],
    allTests: [
      ...content.allTests,
      {
        ...test,
        id: "short-math",
        penalty: { wrong: { points: 1 }, blank: 0.5 },
      },
      { ...test, id: "bare-math" },
    ],
    allVariants: [
      ...content.allVariants,
      { ...variant, id: "short-2020", test: "short-math", year: 2020 },
      {
        ...variant,
        id: "nedelja-2026-11-02",
        test: "short-math",
        kind: "weekly",
        week: "2026-11-02",
      },
      {
        ...variant,
        id: "nedelja-2026-11-02-ftn-math",
        kind: "weekly",
        week: "2026-11-02",
      },
    ],
  };
});

vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));

vi.mock("@/features/tests/finished-tests", () => ({
  getTests: vi.fn(),
  getTestAttempts: vi.fn(),
}));

vi.mock("@/server/env", () => ({ env: {} }));

vi.mock("@/server/db", () => {
  const query: object = new Proxy(
    {},
    {
      get: (_, key) =>
        key === "then"
          ? (done: (rows: object[]) => void) => done(stored.rows)
          : () => query,
    },
  );
  const tx = {
    insert: () => query,
    select: () => query,
  };
  return { db: { transaction: (run: (t: typeof tx) => unknown) => run(tx) } };
});

const idsOf = (variants: { id: string }[]) => variants.map((v) => v.id);

const weeklyOf = (examId: string, day = "2026-11-04") =>
  weeklyVariant(examId, new Date(`${day}T10:00:00Z`))?.id;

const found = async (path: string) => {
  const url = new URL(path, "https://doindeksa.rs");
  const response = await proxy(new NextRequest(url));
  return !response.headers.get("x-middleware-rewrite")?.endsWith("/404");
};

describe("the variants of an exam", () => {
  it("are those of its tests", () => {
    expect(idsOf(variantsOf(first).official)).toEqual([
      "ftn-p1-2026",
      "ftn-p1-2025",
    ]);
    expect(idsOf(variantsOf(first).curated)).toEqual(["ftn-p1-mix-1"]);
    expect(idsOf(variantsOf(second).listed)).toEqual(["short-2020"]);
    expect(idsOf(examPapers(second))).toEqual(["short-2020"]);
    expect(variantsOf(bare).listed).toEqual([]);
  });

  it("belong to every exam that has their test", () => {
    expect(variantsOf("ftn-p5").listed).toEqual(variantsOf(first).listed);
  });

  it("open in that exam only", async () => {
    expect(getVariant(first, "short-2020")).toBeUndefined();
    expect(getVariant(second, "short-2020")?.id).toBe("short-2020");
    expect(await found("/ftn/p1/variants/ftn-p1-2025")).toBe(true);
    expect(await found("/ftn/p1/variants/short-2020")).toBe(false);
    expect(await found("/ftn/p1/variants/short-2020/solutions")).toBe(false);
    expect(await found("/ru/ftn/p2/variants/ftn-p1-2025")).toBe(false);
    expect(await found("/ftn/p2/variants/short-2020")).toBe(true);
    expect(await found("/ftn/p2/variants/short-2020/solutions")).toBe(true);
    expect(await found("/ftn/p2/variants/set-log-001.eks-001")).toBe(true);
  });

  it("are in the sitemap by their solutions under that exam only", async () => {
    const parts = await Promise.all(
      (await generateSitemaps()).map(({ id }) =>
        sitemap({ id: Promise.resolve(String(id)) }),
      ),
    );
    const paths = parts.flat().map((entry) => new URL(entry.url).pathname);
    expect(paths.filter((p) => /^\/ftn\/p\d\/variants\//.test(p))).toEqual([
      "/ftn/p1/variants/ftn-p1-2026/solutions",
      "/ftn/p1/variants/ftn-p1-2025/solutions",
      "/ftn/p1/variants/ftn-p1-mix-1/solutions",
      "/ftn/p2/variants/short-2020/solutions",
    ]);
  });

  it.each([
    ["test", testPagesOf],
    ["solution", solutionPagesOf],
  ])("have prerendered %s pages in that exam only", (_, pagesOf) => {
    const pages = (exam: string) =>
      pagesOf({ params: { locale: "sr-Latn", faculty: "ftn", exam } });
    expect(pages("p1")).toEqual([
      { id: "ftn-p1-2026" },
      { id: "ftn-p1-2025" },
      { id: "ftn-p1-mix-1" },
    ]);
    expect(pages("p2")).toEqual([{ id: "short-2020" }]);
    expect(pages("p4")).toHaveLength(1);
  });

  it("give the exam its weekly variant, if it has any", () => {
    expect(weeklyOf(first)).toBe("nedelja-2026-11-02-ftn-math");
    expect(weeklyOf(second)).toBe("nedelja-2026-11-02");
    expect(weeklyOf(first, "2026-11-11")).toBe("ftn-p1-mix-1");
    expect(weeklyOf(second, "2026-11-11")).toBeUndefined();
    expect(weeklyOf(bare)).toBeUndefined();
  });
});

describe("a test", () => {
  const set = {
    variantId: "set-eks-001.log-001",
    taskIds: ["eks-001", "log-001"],
  };

  const inHistory = (rules: TestRules | null) => {
    vi.mocked(getTests).mockResolvedValue(
      [first, second].map((examId) => ({
        ...set,
        id: examId,
        examId,
        rules,
        finishedAt: new Date(),
      })),
    );
    vi.mocked(getTestAttempts).mockResolvedValue(
      [first, second].map((testId) => ({
        testId,
        taskId: "log-001",
        outcomes: ["right"],
        correct: true,
        durationMs: 0,
      })),
    );
  };

  it("without stored rules is summed up by its exam", async () => {
    inHistory(null);
    const { items } = await testPage("student", first, 0, "sr-Latn");
    expect(items.map(({ score, max }) => [score, max])).toEqual([
      [6, 12],
      [2.5, 6],
    ]);
    expect(items[0]?.tasks).toEqual([
      { number: 1, segment: "none", icon: { text: "aˣ" } },
      { number: 2, segment: "done", icon: { text: "log" } },
    ]);
  });

  it("keeps the rules it was finished under", async () => {
    inHistory({
      weekly: true,
      penalty: { wrong: { points: 2 }, blank: 1 },
      places: {
        "log-001": { points: 9, minutes: 20 },
        "eks-001": { points: 4, minutes: 10 },
      },
    });
    const { items } = await testPage("student", first, 0, "sr-Latn");
    const kept = { score: 8, max: 13, penalized: true, kind: "weekly" };
    expect(items).toMatchObject([kept, kept]);
  });

  it("is finished in the exam it was started in", async () => {
    const startedAt = new Date();
    stored.rows = [{ ...set, examId: first, kind: "custom", startedAt }];
    const finished = await finishTest(
      "student",
      second,
      {
        id: "a",
        variantId: set.variantId,
        startedAt: startedAt.getTime(),
        draft: { answers: [], visits: [] },
      },
      undefined,
    );
    expect(finished).toMatchObject({
      state: "finished",
      examId: first,
      facts: { minutes: 48, max_points: 12 },
    });
  });
});
