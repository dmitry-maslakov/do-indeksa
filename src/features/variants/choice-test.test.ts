import { describe, expect, it, vi } from "vitest";
import { composeTaskIds, swapIds } from "./custom/compose-set";
import { tasksFor } from "./variants";

const choice = "uni-m1";
const written = "ftn-p1";

vi.mock("content-collections", async (importOriginal) => {
  const content = await importOriginal<typeof import("content-collections")>();
  const [test] = content.allTests;
  const exam = content.allExams.find((e) => e.open);
  return {
    ...content,
    allTests: [
      ...content.allTests,
      { ...test, id: "uni-math", answers: "choice" },
    ],
    allExams: [
      ...content.allExams,
      { ...exam, id: "uni-m1", path: "/uni/m1", tests: ["uni-math"], order: 9 },
    ],
  };
});

const compose = (
  examId: string,
  input: Partial<Parameters<typeof composeTaskIds>[1]>,
) =>
  composeTaskIds(
    examId,
    { mode: "exam", topics: [], ...input },
    "s",
  ).ids.sort();

const fieldsIn = async (examId: string) =>
  (await tasksFor(examId, ["eks-001", "eks-002", "log-002"], "sr-Latn")).map(
    (task) => (task.choice ? "options" : task.parts.length),
  );

describe("a choice test", () => {
  it("is composed of tasks with options", () => {
    expect(compose(choice, {})).toEqual([
      "eks-002",
      "fun-003",
      "kv-003",
      "log-002",
    ]);
    const topics = ["exponential-equations", "logarithms"];
    expect(compose(choice, { mode: "topics", topics })).toEqual([
      "eks-002",
      "log-002",
    ]);
    expect(compose(written, { mode: "topics", topics })).toContain("eks-001");
  });

  it("swaps a task only for one with options", () => {
    expect(swapIds(choice, ["eks-001"])).toEqual([["eks-002"]]);
    expect(swapIds(choice, ["eks-002"])).toEqual([undefined]);
    expect(swapIds(written, ["eks-002"])).toEqual([["eks-003"]]);
  });

  it("asks a task with both by its options", async () => {
    expect(await fieldsIn(choice)).toEqual([1, "options", "options"]);
    expect(await fieldsIn(written)).toEqual([1, 1, "options"]);
  });
});
