import { randomUUID } from "node:crypto";
import { omit } from "es-toolkit";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { UnfinishedTest } from "@/features/tests/test-sessions";
import { dayMs, minuteMs } from "@/lib/dates";
import { type LocalTest, testKey, useTestStore } from "./test-store";

const items = vi.hoisted(() => {
  const stored = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  });
  return stored;
});

const storageKey = "do-indeksa-exam";

const tasks = { taskIds: ["a", "b"], parts: [2, 1] };

const saved: LocalTest = {
  testId: "00000000-0000-4000-8000-000000000000",
  startedAt: 0,
  updatedAt: 0,
  current: 0,
  answers: [["y"]],
  visits: [{ task: 0, startedAt: 0, endedAt: 5000 }],
  revision: 1,
  unsaved: false,
  edited: [],
  taskIds: ["a", "b"],
};

const server: UnfinishedTest = {
  id: saved.testId,
  startedAt: 0,
  updatedAt: 0,
  revision: 1,
  taskIds: ["a", "b"],
  draft: { answers: saved.answers, visits: saved.visits },
};

const put = (test: LocalTest) => useTestStore.setState({ tests: { v: test } });

const store = () => useTestStore.getState();
const test = () => store().tests.v;

afterEach(() => {
  useTestStore.setState({ tests: {} });
  items.clear();
  vi.useRealTimers();
});

describe("exam store", () => {
  it("starts a test once with empty answers", () => {
    store().open("v", tasks);
    const first = test()?.testId;
    store().open("v", tasks);
    expect(test()?.testId).toBe(first);
    expect(test()?.answers).toEqual([["", ""], [""]]);
  });

  it("answers parts of the current task", () => {
    store().open("v", tasks);
    store().answer("v", 1, "x");
    expect(test()?.answers).toEqual([["", "x"], [""]]);
  });

  it("fills whole tasks with one answer", () => {
    store().open("v", tasks);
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
    store().open("v", tasks);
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
    store().open("v", tasks, { ...server, updatedAt: Date.now() });
    expect(test()?.answers).toEqual(saved.answers);
    expect(test()?.visits.slice(0, 1)).toEqual(saved.visits);
    expect(test()?.visits).toHaveLength(2);
    expect(test()?.unsaved).toBe(false);
  });

  it("restores a left test without a new visit", () => {
    store().open("v", tasks, server);
    expect(test()?.visits).toEqual(saved.visits);
  });

  it("keeps an open test that has the saved revision", () => {
    put({ ...saved, current: 1, updatedAt: 5 });
    const local = test();
    store().open("v", tasks, { ...server, updatedAt: Date.now() });
    expect(test()).toEqual(local);
  });

  it("keeps a test with unsaved answers when another one is saved later", () => {
    store().open("v", tasks);
    store().answer("v", 0, "x");
    const local = test();
    const later = { ...server, id: randomUUID(), updatedAt: Date.now() + 1000 };
    store().open("v", tasks, later);
    expect(test()).toEqual(local);
    store().accept("v", local as LocalTest, 1);
    store().open("v", tasks, later);
    expect(test()?.testId).toBe(later.id);
  });

  it("keeps a saved test when the other one is older", () => {
    put({ ...saved, updatedAt: 5 });
    store().open("v", tasks, {
      ...server,
      id: randomUUID(),
      updatedAt: 4,
    });
    expect(test()?.testId).toBe(saved.testId);
  });

  it("sends a saved test again when the server has no draft of it", () => {
    put({ ...saved, updatedAt: 5 });
    store().open("v", tasks, server);
    expect(test()?.unsaved).toBe(false);
    store().open("v", tasks);
    expect(test()).toEqual({ ...saved, updatedAt: 5, unsaved: true });
    store().clear("v", { ...saved, updatedAt: 5 });
    expect(test()).toBeUndefined();
  });

  it("does not send a test without a change", () => {
    store().open("v", tasks);
    store().open("v", tasks);
    expect(test()?.unsaved).toBe(false);
  });

  it("resumes a left test from the moment it was last seen", () => {
    vi.useFakeTimers({ now: 30 * dayMs });
    put({ ...saved, updatedAt: 3000 });
    store().resume("v");
    expect(test()?.visits).toEqual([
      { task: 0, startedAt: 0, endedAt: 5000 },
      { task: 0, startedAt: 30 * dayMs, endedAt: 30 * dayMs },
    ]);
    expect(test()?.updatedAt).toBe(30 * dayMs);
  });

  it("marks the current visit as seen until now", () => {
    vi.useFakeTimers({ now: 0 });
    store().open("v", tasks);
    vi.setSystemTime(minuteMs);
    store().seen("v");
    expect(test()?.visits.at(-1)?.endedAt).toBe(minuteMs);
    expect(test()?.updatedAt).toBe(0);
  });

  it("moves a test to the variant with a swapped task", () => {
    vi.useFakeTimers({ now: 0 });
    store().open("v", tasks);
    store().answer("v", 0, "x");
    vi.setSystemTime(minuteMs);
    store().go("v", 1);
    const before = test();
    store().swap("v", "w", ["a", "c"]);
    const swapped = store().tests.w;
    expect(test()).toBeUndefined();
    expect(swapped?.testId).not.toBe(before?.testId);
    expect(swapped?.startedAt).toBe(0);
    expect(swapped?.answers).toEqual([["x", ""], []]);
    expect(swapped?.visits.map((v) => v.task)).toEqual([0, 1]);
  });

  it("answers every part of a swapped task", () => {
    store().open("v", tasks);
    store().swap("v", "w", ["c", "b"]);
    store().answer("w", 2, "z");
    expect(store().tests.w?.answers[0]).toEqual(["", "", "z"]);
  });

  it("gives a test a new id and keeps its answers and visits", () => {
    vi.useFakeTimers({ now: 0 });
    store().open("v", tasks);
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

  it("starts a renewed test without a revision and with every answer unsaved", () => {
    put({ ...saved, revision: 4 });
    store().renew("v", saved.testId);
    expect(test()).toMatchObject({ revision: 0, unsaved: true, edited: [0] });
  });

  it("gives a new id only to the test that was refused", () => {
    store().open("v", tasks);
    const before = test();
    store().renew("v", saved.testId);
    expect(test()).toEqual(before);
  });

  it("clears a test", () => {
    put(saved);
    store().clear("v", saved);
    expect(test()).toBeUndefined();
  });

  it("keeps a test that changed after it was sent", () => {
    put(saved);
    store().answer("v", 0, "x");
    store().clear("v", saved);
    expect(test()?.answers).toEqual([["x"]]);
  });
});

describe("opening a left test", () => {
  const empty: LocalTest = { ...saved, answers: [[""], [""]], updatedAt: 5 };

  it("starts fresh without answers", () => {
    put(empty);
    store().open("v", tasks);
    expect(test()?.testId).not.toBe(saved.testId);
    expect(test()).toMatchObject({ revision: 0, unsaved: false });
    expect(test()?.visits).toHaveLength(1);
  });

  it("takes a later draft of another device instead of an empty one", () => {
    put(empty);
    const later = { ...server, id: randomUUID(), updatedAt: Date.now() };
    store().open("v", tasks, later);
    expect(test()).toMatchObject({
      testId: later.id,
      answers: saved.answers,
      unsaved: false,
    });
  });

  it("keeps the answers and the time it was last seen", () => {
    put(saved);
    store().open("v", tasks);
    store().seen("v");
    expect(test()).toEqual(saved);
  });
});

it("a draft that was opened before does not replace a finished test", () => {
  const draft = { ...server, updatedAt: Date.now() };
  store().open("v", tasks, draft, false);
  expect(test()?.testId).not.toBe(draft.id);
  expect(test()?.answers).toEqual([["", ""], [""]]);
});

describe("saves of a test", () => {
  const two: LocalTest = { ...saved, answers: [["1"], [""]] };
  const stored = (answers: string[][], revision: number): UnfinishedTest => ({
    ...server,
    revision,
    draft: { ...server.draft, answers },
  });

  it("marks answers and moves as unsaved, but not a new test", () => {
    store().open("v", tasks);
    expect(test()).toMatchObject({ unsaved: false, edited: [] });
    store().go("v", 1);
    expect(test()).toMatchObject({ unsaved: true, edited: [] });
    store().answer("v", 0, "x");
    store().fill("v", [0, 1], ["N"]);
    expect(test()?.edited).toEqual([1, 0]);
  });

  it("have nothing left to send once accepted", () => {
    put(two);
    store().answer("v", 0, "2");
    store().accept("v", test() as LocalTest, 2);
    expect(test()).toMatchObject({ revision: 2, unsaved: false, edited: [] });
  });

  it("keep an answer typed during the request unsaved", () => {
    put(two);
    store().answer("v", 0, "2");
    const sent = test() as LocalTest;
    store().go("v", 1);
    store().answer("v", 0, "3");
    store().accept("v", sent, 2);
    expect(test()).toMatchObject({
      answers: [["2"], ["3"]],
      revision: 2,
      unsaved: true,
      edited: [1],
    });
  });

  it("do not lower the revision of a test merged during the request", () => {
    put(two);
    store().open("v", tasks, stored([["1"], ["4"]], 3));
    store().accept("v", two, 2);
    expect(test()).toMatchObject({ answers: [["1"], ["4"]], revision: 3 });
  });

  it("combine a newer stored draft with the unsaved answers", () => {
    put({ ...two, current: 1 });
    store().answer("v", 0, "3");
    const base = test() as LocalTest;
    store().merge("v", base, stored([["9"], ["4"]], 5));
    expect(test()).toMatchObject({
      answers: [["9"], ["3"]],
      current: 1,
      revision: 5,
      unsaved: true,
      edited: [1],
    });
  });

  it("have nothing to send when the stored draft has the same answers", () => {
    put(two);
    store().answer("v", 0, "2");
    const base = test() as LocalTest;
    store().merge("v", base, stored([["2"], [""]], 2));
    expect(test()).toMatchObject({ revision: 2, unsaved: false, edited: [] });
  });

  it("keep the visits of both devices and end on the open task", () => {
    vi.useFakeTimers({ now: 10_000 });
    put(two);
    const visits = [
      { task: 0, startedAt: 0, endedAt: 2000 },
      { task: 1, startedAt: 6000, endedAt: 9000 },
    ];
    store().merge("v", two, {
      ...stored([["1"], ["4"]], 2),
      draft: { answers: [["1"], ["4"]], visits },
    });
    expect(test()?.visits).toEqual([
      { task: 0, startedAt: 0, endedAt: 10_000 },
      { task: 1, startedAt: 6000, endedAt: 9000 },
      { task: 0, startedAt: 10_000, endedAt: 10_000 },
    ]);
  });
});

describe("a test whose tasks changed places", () => {
  const swapped = { ...tasks, taskIds: ["b", "a"] };
  const both: LocalTest = {
    ...saved,
    answers: [["1"], ["4"]],
    edited: [1],
    unsaved: true,
  };

  it("keeps its answers, visits and open task with their tasks", () => {
    put(both);
    store().open("v", swapped);
    expect(test()).toMatchObject({
      taskIds: ["b", "a"],
      answers: [["4"], ["1"]],
      edited: [0],
      current: 1,
      visits: [{ task: 1 }],
    });
  });

  it("restores a draft saved in the old order", () => {
    const updatedAt = Date.now();
    const draft = { ...server.draft, answers: [["1"], [""]] };
    store().open("v", swapped, { ...server, updatedAt, draft });
    expect(test()).toMatchObject({ answers: [[""], ["1"]], current: 0 });
  });

  it("combines drafts saved in different orders", () => {
    put({ ...both, answers: [["1"], ["5"]] });
    store().merge("v", both, {
      ...server,
      revision: 2,
      taskIds: ["b", "a"],
      draft: { ...server.draft, answers: [["4"], ["2"]] },
    });
    expect(test()?.answers).toEqual([["2"], ["5"]]);
  });

  it("keeps the other answers when the new task has another place", () => {
    put(both);
    store().swap("v", "w", ["c", "b"]);
    store().open("w", { ...tasks, taskIds: ["b", "c"] });
    expect(store().tests.w).toMatchObject({
      answers: [["4"], []],
      current: 1,
      edited: [0],
    });
  });

  it("keeps the order of this tab when another tab has a new one", () => {
    put(both);
    const other = { ...both, taskIds: ["b", "a"], answers: [["9"], ["1"]] };
    const state = { tests: { v: { ...other, updatedAt: 5 } } };
    items.set(storageKey, JSON.stringify({ state, version: 6 }));
    useTestStore.persist.rehydrate();
    expect(test()).toMatchObject({
      taskIds: ["a", "b"],
      answers: [["1"], ["9"]],
    });
  });
});

describe("a test open in two tabs", () => {
  const otherTab = (tests: Record<string, LocalTest>) =>
    items.set(storageKey, JSON.stringify({ state: { tests }, version: 6 }));

  it("keeps what the other tab stored", () => {
    put({ ...saved, answers: [["1"], [""]] });
    const other = { ...saved, testId: randomUUID() };
    otherTab({
      v: { ...saved, answers: [["1"], ["4"]], updatedAt: 5, edited: [1] },
      w: other,
    });
    store().answer("v", 0, "2");
    expect(test()).toMatchObject({ answers: [["2"], ["4"]], edited: [1, 0] });
    expect(store().tests.w).toEqual(other);
  });

  it("keeps an own answer that the other tab overwrote", () => {
    put(saved);
    store().answer("v", 0, "2");
    otherTab({ v: { ...saved, revision: 2 } });
    useTestStore.persist.rehydrate();
    expect(test()).toMatchObject({ answers: [["2"]], unsaved: true });
  });

  it("loses a test that the other tab finished", () => {
    put(saved);
    otherTab({});
    useTestStore.persist.rehydrate();
    expect(test()).toBeUndefined();
  });
});

describe("persisted tests", () => {
  const old = {
    ...omit(saved, ["revision", "unsaved", "edited", "taskIds"]),
    updatedAt: 5,
  };
  const upgraded = {
    ...old,
    revision: -1,
    unsaved: true,
    edited: [0],
    taskIds: [],
  };

  const rehydrated = async (version: number) => {
    const state = { tests: { v: old } };
    items.set(storageKey, JSON.stringify({ state, version }));
    await useTestStore.persist.rehydrate();
    return store().tests;
  };

  it("opens a test that the previous release stored with its title", async () => {
    const before = { ...saved, title: "2026", minutes: 48, edited: [0] };
    const state = { tests: { v: { ...before, unsaved: true } } };
    items.set(storageKey, JSON.stringify({ state, version: 6 }));
    await useTestStore.persist.rehydrate();
    store().open("v", tasks);
    expect(test()).toMatchObject({ ...saved, unsaved: true, edited: [0] });
  });

  it("drops tests stored in an older shape", async () => {
    expect(await rehydrated(2)).toEqual({});
  });

  it("moves tests stored without an exam to the first exam", async () => {
    expect(await rehydrated(4)).toEqual({
      [testKey("/ftn/p1", "v")]: upgraded,
    });
  });

  it("combines a test stored without a revision with the saved draft", async () => {
    expect(await rehydrated(5)).toEqual({ v: upgraded });
    const draft = { ...server.draft, answers: [["y"]] };
    store().open("v", tasks, { ...server, revision: 0, draft });
    expect(test()).toMatchObject({
      revision: 0,
      unsaved: false,
      edited: [],
      taskIds: tasks.taskIds,
    });
  });

  it("takes newer answers of the saved draft and keeps its own to the other tasks", async () => {
    const answers = [["5"], ["6"]];
    const state = { tests: { v: { ...old, answers } } };
    const newer = {
      ...server,
      revision: 0,
      draft: { ...server.draft, answers: [["7"], [""]] },
    };
    for (const [updatedAt, expected] of [
      [99_999, [["7"], ["6"]]],
      [4, [["5"], ["6"]]],
    ] as const) {
      useTestStore.setState({ tests: {} });
      items.set(storageKey, JSON.stringify({ state, version: 5 }));
      await useTestStore.persist.rehydrate();
      store().open("v", tasks, { ...newer, updatedAt });
      expect(test()).toMatchObject({ answers: expected, unsaved: true });
    }
  });
});
