import { describe, expect, it } from "vitest";
import { hourMs } from "@/lib/dates";
import { tasksToday } from "./rhythm";
import type { TaskActivity } from "./types";

const now = Date.parse("2026-10-20T21:30:00Z");

const activity = (
  taskId: string,
  hoursAgo: number,
  tz: string | null = "Europe/Belgrade",
): TaskActivity => ({
  taskId,
  topic: "logarithms",
  tz,
  at: now - hoursAgo * hourMs,
});

describe("tasksToday", () => {
  it("counts tasks with an attempt today, each once", () => {
    expect(
      tasksToday(
        [
          activity("a", 1),
          activity("a", 2, "America/New_York"),
          activity("b", 3),
          activity("c", 30),
        ],
        now,
      ),
    ).toBe(2);
  });

  it("takes the day in the session's time zone", () => {
    expect(tasksToday([activity("a", 1, "America/New_York")], now)).toBe(1);
    expect(tasksToday([activity("a", 22, "America/New_York")], now)).toBe(0);
  });

  it("falls back to Belgrade", () => {
    expect(tasksToday([activity("a", 22, null)], now)).toBe(1);
    expect(tasksToday([activity("a", 24, null)], now)).toBe(0);
  });
});
