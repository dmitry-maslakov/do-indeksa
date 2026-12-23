import { describe, expect, it } from "vitest";
import { hourMs } from "@/lib/dates";
import { tasksToday } from "./rhythm";
import { taskLog } from "./task-log.fixture";
import type { LoggedSubmit } from "./types";

const now = Date.parse("2026-10-20T21:30:00Z");

const submit = (
  hoursAgo: number,
  over: Partial<LoggedSubmit> = {},
): LoggedSubmit => ({
  at: now - hoursAgo * hourMs,
  kind: "first",
  outcomes: ["wrong"],
  correct: false,
  keyRev: "k1",
  tz: "Europe/Belgrade",
  ...over,
});

const today = (...tasks: LoggedSubmit[][]) =>
  tasksToday(
    tasks.map((submits) => taskLog({ submits })),
    now,
  );

describe("tasksToday", () => {
  it("counts tasks with an attempt today, each once", () => {
    expect(
      today(
        [submit(2, { tz: "America/New_York" }), submit(1)],
        [submit(3)],
        [submit(30)],
        [],
      ),
    ).toBe(2);
  });

  it("takes the day in the session's time zone", () => {
    const tz = "America/New_York";
    expect(today([submit(1, { tz })])).toBe(1);
    expect(today([submit(22, { tz })])).toBe(0);
  });

  it("falls back to Belgrade", () => {
    expect(today([submit(22, { tz: null })])).toBe(1);
    expect(today([submit(24, { tz: null })])).toBe(0);
  });

  it("counts an attempt in a test, but not one without an answer", () => {
    expect(
      today(
        [submit(1, { kind: "mock" })],
        [submit(1, { outcomes: ["right", "dontKnow"] })],
      ),
    ).toBe(1);
  });
});
