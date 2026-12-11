import { describe, expect, it } from "vitest";
import { defaultPolicy } from "../policy";
import { obs } from "../status/observations.fixture";
import type { Difficulty, Observation } from "../types";
import { abilityOf, chance, levelAt } from "./elo";

const lastStep = (history: Observation[], next: Observation, from = 0) => {
  const before = abilityOf(history, from);
  const after = abilityOf([...history, next], from);
  return (after - before) / (next.credit - chance(before, next.difficulty));
};

describe("chance", () => {
  it.each([
    [-2, 1],
    [-1, 2],
    [0, 3],
    [1, 4],
  ] as [number, Difficulty][])(
    "is even at the anchor %i of d%i",
    (ability, difficulty) => {
      expect(chance(ability, difficulty)).toBeCloseTo(0.5);
    },
  );

  it("falls as the task gets harder", () => {
    expect(chance(0, 2)).toBeGreaterThan(chance(0, 3));
    expect(chance(0, 3)).toBeGreaterThan(chance(0, 4));
  });
});

describe("levelAt", () => {
  it("takes the level whose chance is closest to the target", () => {
    expect(levelAt(-1.2)).toBe(1);
    expect(levelAt(-0.2)).toBe(2);
    expect(levelAt(0.8)).toBe(3);
    expect(levelAt(3)).toBe(4);
  });
});

describe("abilityOf", () => {
  it("stays at the start without observations", () => {
    expect(abilityOf([], -1)).toBe(-1);
  });

  it("moves up after a clean result and down after a fail", () => {
    expect(abilityOf([obs("clean", {})], 0)).toBeCloseTo(0.6);
    expect(abilityOf([obs("fail", {})], 0)).toBeCloseTo(-0.6);
    expect(abilityOf([obs("helped", {})], 0)).toBeCloseTo(-0.12);
  });

  it("trusts a right answer less when it could be a guess", () => {
    const written = abilityOf([obs("clean", {})], 0);
    const choice = abilityOf([{ ...obs("clean", {}), guess: 0.2 }], 0);
    expect(choice).toBeGreaterThan(0);
    expect(choice).toBeLessThan(written);
  });

  it("starts a new student at medium and reaches exam level after three clean answers", () => {
    const start = defaultPolicy.startAbility;
    expect(levelAt(start)).toBe(2);
    const clean = [0, 1, 2].map((hours) =>
      obs("clean", { difficulty: 2, hours }),
    );
    expect(levelAt(abilityOf(clean, start))).toBe(3);
  });

  it("drops a struggling new student to easy after two fails", () => {
    const fails = [0, 1].map((hours) => obs("fail", { difficulty: 2, hours }));
    expect(levelAt(abilityOf(fails, defaultPolicy.startAbility))).toBe(1);
  });

  it("replays observations in time order", () => {
    const history = [obs("fail", { hours: 2 }), obs("clean", { hours: 1 })];
    expect(abilityOf(history, 0)).toBe(abilityOf(history.toReversed(), 0));
  });

  it("takes smaller steps as evidence grows", () => {
    const history = Array.from({ length: 4 }, () => obs("clean", {}));
    expect(lastStep(history, obs("clean", {}))).toBeCloseTo(
      defaultPolicy.stepBase / (1 + defaultPolicy.stepDecay * 4),
    );
  });

  it("never steps below the floor", () => {
    const history = Array.from({ length: 50 }, (_, i) =>
      obs(i % 2 ? "clean" : "fail", {}),
    );
    expect(lastStep(history, obs("clean", {}))).toBeCloseTo(
      defaultPolicy.stepFloor,
    );
  });

  it("halves the evidence every seven days without practice", () => {
    const history = Array.from({ length: 4 }, () => obs("clean", {}));
    const weekLater = obs("clean", { hours: 7 * 24 });
    expect(lastStep(history, weekLater)).toBeCloseTo(
      defaultPolicy.stepBase / (1 + defaultPolicy.stepDecay * 2),
    );
    expect(lastStep(history, obs("clean", { hours: 14 * 24 }))).toBeGreaterThan(
      lastStep(history, weekLater),
    );
  });
});
