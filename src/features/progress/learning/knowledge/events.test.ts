import { describe, expect, it } from "vitest";
import { hourMs } from "@/lib/dates";
import { at, reveal, submit, taskLog } from "../task-log.fixture";
import { eventsOf } from "./events";

const gap = hourMs;

const kinds = (...logs: Parameters<typeof taskLog>[0][]) =>
  eventsOf(logs.map(taskLog), gap).map((e) =>
    e.kind === "open" ? `open${e.test ? " test" : ""}` : e.kind,
  );

describe("eventsOf", () => {
  it("opens an attempt before the first event and after an hour without one", () => {
    expect(
      kinds({
        submits: [
          submit(0, ["wrong"]),
          submit(5, ["right"]),
          submit(70, ["right"]),
        ],
      }),
    ).toEqual(["open", "submit", "submit", "open", "submit"]);
  });

  it("opens a test attempt for answers given in a test", () => {
    expect(
      kinds({
        submits: [
          submit(0, ["wrong"]),
          { ...submit(1, ["right"]), kind: "mock" },
        ],
      }),
    ).toEqual(["open", "submit", "open test", "submit"]);
  });

  it("keeps one attempt across a test review and the bank", () => {
    const wrong = { ...submit(0, ["wrong"]), kind: "mock" as const };
    const solution = (minutes: number) => ({
      ...reveal(minutes, "solution"),
      kind: "mock" as const,
    });
    expect(
      kinds({ submits: [wrong, submit(9, ["right"])], reveals: [solution(5)] }),
    ).toEqual(["open test", "submit", "reveal", "submit"]);
    expect(
      kinds({ submits: [wrong, submit(5, ["right"])], reveals: [solution(9)] }),
    ).toEqual(["open test", "submit", "submit", "reveal"]);
  });

  it("opens a test attempt after practice with a look at a review", () => {
    expect(
      kinds({
        submits: [
          submit(0, ["wrong"]),
          { ...submit(9, ["right"]), kind: "mock" },
        ],
        reveals: [{ ...reveal(5, "solution"), kind: "mock" }],
      }),
    ).toEqual(["open", "submit", "reveal", "open test", "submit"]);
  });

  it("numbers the hints and keeps the reveals and skips in time order", () => {
    const events = eventsOf(
      [
        taskLog({
          reveals: [
            reveal(1, "hint2"),
            reveal(3, "answer"),
            reveal(0, "hint1"),
          ],
          skips: [at(4)],
        }),
      ],
      gap,
    );
    expect(events.map((e) => (e.kind === "hint" ? e.n : e.kind))).toEqual([
      "open",
      1,
      2,
      "reveal",
      "skip",
    ]);
  });

  it("leaves out answers that decide nothing, but keeps a don't know", () => {
    expect(
      kinds({ submits: [submit(0, ["empty"]), submit(1, ["dontKnow"])] }),
    ).toEqual(["open", "submit"]);
    expect(
      kinds({
        submits: [
          submit(0, ["right", "empty"]),
          submit(1, ["right", "unreadable"]),
          submit(2, ["right", "right"]),
        ],
      }),
    ).toEqual(["open", "submit"]);
  });

  it("merges the tasks in time order and dates events in the student's zone", () => {
    const events = eventsOf(
      [
        taskLog({ taskId: "a", submits: [submit(970, ["right"])] }),
        taskLog({
          taskId: "b",
          tz: "America/New_York",
          submits: [submit(960, ["right"])],
        }),
      ],
      gap,
    );
    expect(events.map((e) => [e.taskId, e.day])).toEqual([
      ["b", "2026-10-20"],
      ["b", "2026-10-20"],
      ["a", "2026-10-21"],
      ["a", "2026-10-21"],
    ]);
  });

  it("orders answers of the same time by task id", () => {
    const a = taskLog({ taskId: "a", submits: [submit(0, ["right"])] });
    const b = taskLog({ taskId: "b", submits: [submit(0, ["right"])] });
    const steps = [
      ["a", "open"],
      ["a", "submit"],
      ["b", "open"],
      ["b", "submit"],
    ];
    for (const logs of [
      [a, b],
      [b, a],
    ])
      expect(eventsOf(logs, gap).map((e) => [e.taskId, e.kind])).toEqual(steps);
  });
});
