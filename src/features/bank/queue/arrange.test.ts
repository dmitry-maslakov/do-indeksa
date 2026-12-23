import { describe, expect, it } from "vitest";
import { visitGapMs } from "@/features/progress/learning/rhythm";
import { arrange, keepVisit, listed, progressOf } from "./arrange";
import type { Queue, QueueRow } from "./queue";

const row = (id: string, rest: Partial<QueueRow> = {}): QueueRow => ({
  id,
  html: id,
  label: id,
  exam: null,
  level: "easy",
  ...rest,
});

const rows = (...ids: string[]) => ids.map((id) => row(id));

const ids = (list: QueueRow[]) => list.map((r) => r.id);

describe("arrange", () => {
  const queue = {
    visit: rows("v1", "v2"),
    upcoming: [
      row("u1", { repeat: true, reason: "repeatDue" }),
      ...rows("u2", "u3"),
    ],
  };

  it("leaves a queue that already has the task in the visit", () => {
    expect(arrange(queue, "v1")).toBe(queue);
  });

  it("leaves a queue that does not know the task", () => {
    expect(arrange(queue, "x")).toBe(queue);
  });

  it("moves the first upcoming task to the end of the visit", () => {
    const next = arrange(queue, "u1");
    expect(ids(next.visit)).toEqual(["v1", "v2", "u1"]);
    expect(ids(next.upcoming)).toEqual(["u2", "u3"]);
  });

  it("moves any upcoming task, keeping the order of the rest", () => {
    const next = arrange(queue, "u3");
    expect(ids(next.visit)).toEqual(["v1", "v2", "u3"]);
    expect(ids(next.upcoming)).toEqual(["u1", "u2"]);
  });

  it("keeps the repeat mark of the moved task and drops its pick reason", () => {
    const [moved] = arrange(queue, "u1").visit.slice(-1);
    expect(moved).toEqual(row("u1", { repeat: true }));
  });
});

describe("keepVisit", () => {
  const queue = (at: number, visit: QueueRow[], ...upcoming: string[]) => ({
    at,
    earlier: false,
    visit,
    upcoming: rows(...upcoming),
  });
  const shown: Queue = queue(0, rows("a", "b"), "c", "d");

  it("keeps a task that the new queue does not know as opened", () => {
    const next = keepVisit(shown, queue(1, rows("a", "c"), "b", "d", "e"));
    expect(ids(next.visit)).toEqual(["a", "b", "c"]);
    expect(ids(next.upcoming)).toEqual(["d", "e"]);
  });

  it("takes the rows of the new queue", () => {
    const solved = row("a", { status: "solved" });
    const next = keepVisit(shown, queue(1, [solved], "b"));
    expect(next.visit).toEqual([solved, row("b")]);
  });

  it("starts over once the visit has ended", () => {
    const next = queue(visitGapMs, rows("d"), "a", "b");
    expect(keepVisit(shown, next)).toBe(next);
  });

  it("starts over for another profile", () => {
    const next = queue(1, rows("d"), "a", "b");
    const owned = { ...shown, owner: "p1" };
    expect(keepVisit(owned, next)).toBe(next);
    const other = { ...next, owner: "p2" };
    expect(keepVisit(owned, other)).toBe(other);
  });

  it("keeps the visit when the first task creates the profile", () => {
    const next = { ...queue(1, rows("c"), "b", "d"), owner: "p1" };
    expect(ids(keepVisit(shown, next).visit)).toEqual(["a", "b", "c"]);
  });
});

describe("listed", () => {
  const queue = {
    visit: rows("v1"),
    upcoming: rows("u1"),
  };

  it("finds a task in any section", () => {
    expect(["v1", "u1"].map((id) => listed(queue, id))).toEqual([true, true]);
  });

  it("does not find a task the queue does not have", () => {
    expect(listed(queue, "x")).toBe(false);
  });
});

describe("progressOf", () => {
  const visit = [
    row("a", { status: "solved" }),
    row("b", { status: "wrong" }),
    row("c", { status: "revealed" }),
    row("d", { status: "solved" }),
    row("e"),
  ];

  it("gives the place of the current task and the right ones before it", () => {
    expect(progressOf({ visit, upcoming: [] }, "e")).toEqual({
      position: 5,
      right: 2,
    });
  });

  it("counts only what precedes a task in the middle of the visit", () => {
    expect(progressOf({ visit, upcoming: [] }, "b")).toEqual({
      position: 2,
      right: 1,
    });
  });

  it("has nothing before the first task", () => {
    expect(progressOf({ visit, upcoming: [] }, "a")).toEqual({
      position: 1,
      right: 0,
    });
  });

  it("does not know a task outside the visit", () => {
    expect(progressOf({ visit, upcoming: rows("u") }, "u")).toBeUndefined();
  });
});
