import { afterEach, describe, expect, it, vi } from "vitest";
import { dayMs, minuteMs } from "@/lib/dates";
import { type LocalTest, testKey, useTestStore } from "./test-store";

const meta = {
  title: "2026",
  minutes: 48,
  parts: [2, 1],
};

const saved: LocalTest = {
  testId: "00000000-0000-4000-8000-000000000000",
  title: "2026",
  minutes: 48,
  startedAt: 0,
  updatedAt: 0,
  current: 0,
  answers: [["y"]],
  visits: [{ task: 0, startedAt: 0, endedAt: 5000 }],
};

const store = () => useTestStore.getState();
const test = () => store().tests.v;

afterEach(() => {
  vi.unstubAllGlobals();
  store().clear("v");
  store().clear("w");
  vi.useRealTimers();
});

describe("exam store", () => {
  it("starts a test once with empty answers", () => {
    store().start("v", meta);
    const first = test()?.testId;
    store().start("v", meta);
    expect(test()?.testId).toBe(first);
    expect(test()?.answers).toEqual([["", ""], [""]]);
  });

  it("answers parts of the current task", () => {
    store().start("v", meta);
    store().answer("v", 1, "x");
    expect(test()?.answers).toEqual([["", "x"], [""]]);
  });

  it("fills whole tasks with one answer", () => {
    store().start("v", meta);
    store().answer("v", 1, "B");
    store().fill("v", [0], ["N"]);
    expect(test()?.answers).toEqual([["N"], [""]]);
    store().fill("v", [0, 1], ["A", ""]);
    expect(test()?.answers).toEqual([
      ["A", ""],
      ["A", ""],
    ]);
    expect(test()?.answers[0]).not.toBe(test()?.answers[1]);
  });

  it("records each visit to a task", () => {
    vi.useFakeTimers({ now: 0 });
    store().start("v", meta);
    vi.setSystemTime(90_000);
    store().go("v", 1);
    vi.setSystemTime(120_000);
    store().go("v", 0);
    expect(test()?.visits).toEqual([
      { task: 0, startedAt: 0, endedAt: 90_000 },
      { task: 1, startedAt: 90_000, endedAt: 120_000 },
      { task: 0, startedAt: 120_000, endedAt: 120_000 },
    ]);
    expect(test()?.current).toBe(0);
  });

  it("restores a test for a variant without one and opens a new visit", () => {
    store().restore("v", saved);
    expect(test()?.answers).toEqual(saved.answers);
    expect(test()?.visits.slice(0, 1)).toEqual(saved.visits);
    expect(test()?.visits).toHaveLength(2);
  });

  it("keeps a newer local test when restoring", () => {
    store().start("v", meta);
    store().answer("v", 0, "x");
    const local = test();
    store().restore("v", saved);
    expect(test()).toBe(local);
  });

  it("replaces an older local test when restoring", () => {
    store().start("v", meta);
    const newer = { ...saved, updatedAt: Date.now() + 1 };
    store().restore("v", newer);
    expect(test()?.testId).toBe(newer.testId);
  });

  it("resumes a left test from the moment it was last seen", () => {
    vi.useFakeTimers({ now: 30 * dayMs });
    store().hold("v", { ...saved, updatedAt: 3000 });
    store().resume("v");
    expect(test()?.visits).toEqual([
      { task: 0, startedAt: 0, endedAt: 5000 },
      { task: 0, startedAt: 30 * dayMs, endedAt: 30 * dayMs },
    ]);
    expect(test()?.updatedAt).toBe(30 * dayMs);
  });

  it("marks the current visit as seen until now", () => {
    vi.useFakeTimers({ now: 0 });
    store().start("v", meta);
    vi.setSystemTime(minuteMs);
    store().seen("v");
    expect(test()?.visits.at(-1)?.endedAt).toBe(minuteMs);
    expect(test()?.updatedAt).toBe(0);
  });

  it("moves a test to the variant with a swapped task", () => {
    vi.useFakeTimers({ now: 0 });
    store().start("v", meta);
    store().answer("v", 0, "x");
    vi.setSystemTime(minuteMs);
    store().go("v", 1);
    const before = test();
    store().swap("v", "w");
    const swapped = store().tests.w;
    expect(test()).toBeUndefined();
    expect(swapped?.testId).not.toBe(before?.testId);
    expect(swapped?.startedAt).toBe(0);
    expect(swapped?.answers).toEqual([["x", ""], []]);
    expect(swapped?.visits.map((v) => v.task)).toEqual([0, 1]);
  });

  it("answers every part of a swapped task", () => {
    store().start("v", meta);
    store().swap("v", "w");
    store().answer("w", 2, "z");
    expect(store().tests.w?.answers[0]).toEqual(["", "", "z"]);
  });

  it("gives a test a new id and keeps its answers and visits", () => {
    vi.useFakeTimers({ now: 0 });
    store().start("v", meta);
    store().answer("v", 0, "x");
    vi.setSystemTime(minuteMs);
    store().go("v", 1);
    const before = test();
    vi.setSystemTime(2 * minuteMs);
    store().renew("v", before?.testId ?? "");
    const renewed = test();
    expect(renewed?.testId).not.toBe(before?.testId);
    expect(renewed).toEqual({
      ...before,
      testId: renewed?.testId,
      updatedAt: 2 * minuteMs,
    });
  });

  it("gives a new id only to the test that was refused", () => {
    store().start("v", meta);
    const before = test();
    store().renew("v", saved.testId);
    expect(test()).toEqual(before);
  });

  it("clears a test", () => {
    store().start("v", meta);
    store().clear("v");
    expect(test()).toBeUndefined();
  });
});

describe("persisted tests", () => {
  const rehydrated = async (version: number) => {
    const items = new Map([
      [
        "do-indeksa-exam",
        JSON.stringify({ state: { tests: { v: saved } }, version }),
      ],
    ]);
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => items.set(key, value),
      removeItem: (key: string) => items.delete(key),
    });
    vi.resetModules();
    const { useTestStore: persisted } = await import("./test-store");
    await persisted.persist.rehydrate();
    return persisted.getState().tests;
  };

  it("drops tests stored in an older shape", async () => {
    expect(await rehydrated(2)).toEqual({});
  });

  it("moves tests stored without an exam to the first exam", async () => {
    expect(await rehydrated(4)).toEqual({ [testKey("/ftn/p1", "v")]: saved });
  });
});
