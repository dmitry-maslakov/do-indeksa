import { range, uniq } from "es-toolkit";
import { describe, expect, it } from "vitest";
import { compose, drawByDifficulty, drawByTopic, swap } from "./compose";

describe("compose", () => {
  const exam = ["a1", "b1"];
  const draw = (topics?: string[]) =>
    topics ? topics.filter((t) => t === "a") : exam;

  it("draws like the exam", () => {
    expect(compose(draw, "exam", ["a"])).toEqual({
      ids: exam,
      fallback: false,
    });
  });

  it("draws from the chosen topics", () => {
    expect(compose(draw, "topics", ["a", "z"])).toEqual({
      ids: ["a"],
      fallback: false,
    });
  });

  it("falls back to the exam when nothing matches", () => {
    expect(compose(draw, "topics", ["z"])).toEqual({
      ids: exam,
      fallback: true,
    });
  });
});

describe("drawByTopic", () => {
  const pool = {
    byPosition: [["a1", "a2"], [], ["b1", "b2"], ["c1"]],
    byTopic: new Map([
      ["a", ["a1", "a2"]],
      ["b", ["b1", "b2"]],
      ["c", ["c1"]],
    ]),
  };

  it("takes one task per position that has tasks", () => {
    const ids = drawByTopic(pool, 4)();
    expect(ids.map((id) => id[0])).toEqual(["a", "b", "c"]);
  });

  it("draws only from chosen topics", () => {
    expect(drawByTopic(pool, 3)(["b"]).sort()).toEqual(["b1", "b2"]);
  });

  it("draws every position and task of a shorter test in time", () => {
    const tests = range(200).map(() => drawByTopic(pool, 2)().join());
    expect(uniq(tests).sort()).toEqual([
      "a1,b1",
      "a1,b2",
      "a1,c1",
      "a2,b1",
      "a2,b2",
      "a2,c1",
      "b1,c1",
      "b2,c1",
    ]);
  });
});

describe("drawByDifficulty", () => {
  const places = [[1], [1], [2], [2], [3], [3]];
  const tasks = ["a", "b"].flatMap((topic) =>
    places.flatMap(([difficulty = 1], i) => ({
      id: `${topic}${difficulty}-${i}`,
      topic,
      difficulty,
    })),
  );
  const draw = (size: number, topics?: string[]) =>
    drawByDifficulty({ places, tasks }, size)(topics);

  it("fills every place", () => {
    expect(draw(6).map((id) => id[1])).toEqual(["1", "1", "2", "2", "3", "3"]);
  });

  it("spreads a short test over the places", () => {
    expect(draw(3).map((id) => id[1])).toEqual(["1", "2", "3"]);
  });

  it("draws only from chosen topics", () => {
    const ids = draw(6, ["b"]);
    expect(ids).toHaveLength(6);
    expect(ids.every((id) => id.startsWith("b"))).toBe(true);
    expect(draw(6, ["z"])).toEqual([]);
  });
});

describe("swap", () => {
  it("cycles through the other tasks of the same topic", () => {
    const same = ["a1", "a2", "a3"];
    expect(swap(same, ["a2", "b1"], 0)).toEqual(["a3", "b1"]);
    expect(swap(same, ["a3", "b1"], 0)).toEqual(["a1", "b1"]);
  });

  it("skips tasks already in the variant", () => {
    expect(swap(["b1", "b2"], ["b1", "b2"], 0)).toBeUndefined();
    expect(swap(["c1"], ["c1"], 0)).toBeUndefined();
  });

  it("has nothing to swap in an unknown topic", () => {
    expect(swap([], ["z1"], 0)).toBeUndefined();
  });
});
