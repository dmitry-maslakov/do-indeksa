import { describe, expect, it } from "vitest";
import { composeTaskIds, swapIds } from "./compose-set";

const exam = "ftn-p1";

describe("composeTaskIds", () => {
  it.each([
    [
      "seed-0",
      { mode: "exam" as const, topics: [] },
      "kb-003 kv-003 log-002 eks-003 trig-001 vek-002 plan-001 ster-001 fun-003 komb-002",
    ],
    [
      "seed-1",
      { mode: "exam" as const, topics: [], size: 5 },
      "kb-003 kv-002 eks-003 vek-002 ster-001",
    ],
    [
      "seed-0",
      {
        mode: "topics" as const,
        topics: ["exponential-equations", "logarithms"],
        size: 4,
      },
      "log-001 log-002 eks-002 eks-003",
    ],
  ])("keeps the test of %s", (seed, input, ids) => {
    expect(composeTaskIds(exam, input, seed)).toEqual({
      ids: ids.split(" "),
      fallback: false,
    });
  });
});

describe("swapIds", () => {
  it("offers the next task of the same topic", () => {
    expect(
      swapIds(exam, ["log-001", "eks-002", "vek-002", "ster-001", "fun-003"]),
    ).toEqual([
      ["log-002", "eks-002", "vek-002", "ster-001", "fun-003"],
      ["log-001", "eks-003", "vek-002", "ster-001", "fun-003"],
      undefined,
      undefined,
      ["log-001", "eks-002", "vek-002", "ster-001", "fun-002"],
    ]);
  });
});
