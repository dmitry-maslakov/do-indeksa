import { describe, expect, it, vi } from "vitest";
import { composeTaskIds, swapIds } from "./custom/compose-set";
import { slotsOf, tasksFor } from "./variants";

const choice = "uni-m1";
const written = "ftn-p1";

vi.mock("content-collections", async (importOriginal) => {
  const content = await importOriginal<typeof import("content-collections")>();
  const test = content.allTests.find((t) => t.id === "ftn-math");
  const exam = content.allExams.find((e) => e.id === "ftn-p1");
  return {
    ...content,
    allTests: [
      ...content.allTests,
      {
        ...test,
        id: "uni-math",
        answers: "choice",
        penalty: { wrong: { share: 0.16 }, blank: 0.5 },
      },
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

  it("gives each place what its penalty costs", () => {
    const costsIn = (examId: string) =>
      slotsOf(examId, ["eks-002"]).map((slot) => slot.costs);
    expect(costsIn(choice)).toEqual([{ wrong: 0.96, blank: 0.5 }]);
    expect(costsIn(written)).toEqual([undefined]);
  });

  it("asks a task with both by its options", async () => {
    expect(await fieldsIn(choice)).toEqual([1, "options", "options"]);
    expect(await fieldsIn(written)).toEqual([1, 1, "options"]);
  });
});
