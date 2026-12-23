import { describe, expect, it } from "vitest";
import { examOf } from "@/features/catalog/exams";
import { getTask } from "@/features/catalog/tasks";
import { composeTaskIds, swapIds } from "./compose-set";

const exam = "ftn-p1";

const topicsOf = (ids: string[]) => ids.map((id) => getTask(id)?.topic ?? "");

describe("composeTaskIds", () => {
  const { placeTopics } = examOf(exam);

  it("takes a task from the topic of each place", () => {
    const { ids, fallback } = composeTaskIds(exam, {
      mode: "exam",
      topics: [],
    });
    expect(topicsOf(ids)).toEqual(placeTopics);
    expect(fallback).toBe(false);
  });

  it("takes a short test from different places in exam order", () => {
    const input = { mode: "exam" as const, topics: [], size: 5 };
    const drawn = topicsOf(composeTaskIds(exam, input).ids);
    expect(drawn).toHaveLength(5);
    expect(placeTopics.filter((topic) => drawn.includes(topic))).toEqual(drawn);
  });

  it("takes different tasks of the chosen topics in exam order", () => {
    const { ids, fallback } = composeTaskIds(exam, {
      mode: "topics",
      topics: ["exponential-equations", "logarithms"],
      size: 4,
    });
    expect(new Set(ids).size).toBe(4);
    const drawn = topicsOf(ids);
    expect(new Set(drawn)).toEqual(
      new Set(["logarithms", "exponential-equations"]),
    );
    expect(drawn.lastIndexOf("logarithms")).toBeLessThan(
      drawn.indexOf("exponential-equations"),
    );
    expect(fallback).toBe(false);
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
