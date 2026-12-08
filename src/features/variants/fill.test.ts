import { countBy, range } from "es-toolkit";
import { describe, expect, it } from "vitest";
import { type Candidate, fill } from "./fill";

const tasksOf = (topic: string, ...difficulties: number[]): Candidate[] =>
  difficulties.map((difficulty, i) => ({
    id: `${topic}-${difficulty}-${i}`,
    topic,
    difficulty,
  }));

const all = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5];
const places = [[1], [1, 2], [2], [2, 3], [3], [3, 4], [4], [5]];
const ample = ["a", "b", "c"].flatMap((topic) => tasksOf(topic, ...all));
const seeds = range(10).map((i) => `seed-${i}`);

const topicOf = (id: string) => id.split("-")[0] ?? "";
const difficultyOf = (id: string) => Number(id.split("-")[1]);

describe.each(seeds)("fill with %s", (seed) => {
  it("fills each place at its difficulty without repeats", () => {
    const ids = fill(places, ample, seed);
    expect(new Set(ids).size).toBe(places.length);
    ids.forEach((id, i) => {
      expect(places[i]).toContain(difficultyOf(id));
    });
  });

  it("spreads over the topics", () => {
    const counts = Object.values(countBy(fill(places, ample, seed), topicOf));
    expect(counts.sort()).toEqual([2, 3, 3]);
  });

  it("keeps a topic for the hard place that has no other", () => {
    const pool = [...tasksOf("a", 1, 2), ...tasksOf("b", 1)];
    expect(fill([[1], [2]], pool, seed)).toEqual(["b-1-0", "a-2-1"]);
  });

  it("takes a topic again when the pool has no other", () => {
    const pool = [...tasksOf("a", 1, 1, 1, 2, 2), ...tasksOf("b", 2)];
    expect(countBy(fill([[1], [1], [2], [2]], pool, seed), topicOf)).toEqual({
      a: 3,
      b: 1,
    });
  });
});

describe("fill", () => {
  it("is stable for a seed and varies with it", () => {
    const tests = seeds.map((seed) => fill(places, ample, seed).join());
    expect(seeds.map((seed) => fill(places, ample, seed).join())).toEqual(
      tests,
    );
    expect(new Set(tests).size).toBeGreaterThan(1);
  });

  it("returns what a small pool can fill", () => {
    expect(fill(places, tasksOf("a", 5, 5), "s")).toHaveLength(1);
    expect(fill(places, [], "s")).toEqual([]);
  });
});
