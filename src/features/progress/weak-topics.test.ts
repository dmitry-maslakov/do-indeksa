import { describe, expect, it } from "vitest";
import { weakTopics } from "./weak-topics";

const stat = (topic: string, attempts: number, right: number) => ({
  taskId: `${topic}-${attempts}`,
  topic,
  attempts,
  right,
});

describe("weakTopics", () => {
  it("ranks the topics with enough recent attempts from the weakest", () => {
    const stats = [
      stat("y", 3, 3),
      stat("x", 2, 1),
      stat("x", 1, 0),
      stat("z", 1, 0),
    ];
    expect(weakTopics(stats, ["w", "y", "x", "z"])).toEqual(["x", "y"]);
  });

  it("returns at most three", () => {
    const stats = [
      stat("a", 4, 4),
      stat("b", 4, 3),
      stat("c", 4, 2),
      stat("d", 4, 1),
    ];
    expect(weakTopics(stats, ["a", "b", "c", "d"])).toEqual(["d", "c", "b"]);
  });

  it("keeps the exam order when the rounded percentages are equal", () => {
    const stats = [stat("a", 201, 101), stat("b", 200, 100), stat("c", 3, 0)];
    expect(weakTopics(stats, ["b", "a", "c"])).toEqual(["c", "b", "a"]);
    expect(weakTopics(stats, ["a", "b", "c"])).toEqual(["c", "a", "b"]);
  });
});
