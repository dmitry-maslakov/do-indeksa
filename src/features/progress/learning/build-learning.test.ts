import { describe, expect, it, vi } from "vitest";
import { dayMs } from "@/lib/dates";
import { learningAsOf } from "./build-learning";
import { eventsOf } from "./knowledge/events";
import {
  at,
  days,
  logStart,
  reveal,
  submit,
  taskLog,
} from "./task-log.fixture";

vi.mock("./knowledge/events", { spy: true });

const log = taskLog({
  taskId: "log-001",
  submits: [submit(0, ["wrong"]), submit(days(2), ["right"])],
});

const evidence = {
  logs: [log],
  activity: [0, days(2)].map((minutes) => ({
    taskId: "log-001",
    topic: "logarithms",
    tz: null,
    at: at(minutes),
  })),
};

const now = logStart + 3 * dayMs;

describe("learningAsOf", () => {
  const learningAt = learningAsOf("ftn-p1", evidence, now);
  const chance = (moment: number) =>
    learningAt(moment).topics.get("logarithms")?.status.fill;

  it("folds the log up to the moment", () => {
    const earlier = learningAt(logStart + dayMs);
    expect(earlier.tasks.get("log-001")).toMatchObject({
      lastResult: "wrong",
      tries: 1,
      lastTryAt: at(0),
    });
    expect(earlier.topics.get("logarithms")?.status.state).toBe("warming");
    expect(chance(logStart + dayMs)).toBeLessThan(chance(at(0)) ?? 0);
  });

  it("uses everything logged by the present", () => {
    const present = learningAt(now);
    expect(present.tasks.get("log-001")).toMatchObject({
      lastResult: "clean",
      tries: 2,
      dueAt: at(days(2)) + 30 * dayMs,
    });
    expect(chance(now)).toBeGreaterThan(chance(logStart + dayMs) ?? 1);
  });

  it("leaves out what is logged at the moment itself", () => {
    const untouched = learningAt(at(0));
    expect(untouched.tasks.size).toBe(0);
    expect(untouched.topics.get("logarithms")?.status.state).toBe("notStarted");
  });
});

describe("learningAsOf at several moments", () => {
  const evidenceBefore = (minutes: number) => {
    const until = ({ at: logged }: { at: number }) => logged < at(minutes);
    const logs = [
      taskLog({
        taskId: "log-001",
        submits: [
          submit(0, ["wrong"]),
          submit(70, ["wrong"]),
          submit(days(2), ["right"]),
        ].filter(until),
        reveals: [reveal(1, "hint1")].filter(until),
        skips: [at(200)].filter((skipped) => skipped < at(minutes)),
      }),
      taskLog({
        taskId: "log-002",
        submits: [submit(30, ["right"]), submit(days(1), ["right"])].filter(
          until,
        ),
        reveals: [reveal(75, "solution")].filter(until),
      }),
      taskLog({
        taskId: "eks-001",
        topic: "exponential-equations",
        submits: [submit(40, ["wrong"]), submit(80, ["dontKnow"])].filter(
          until,
        ),
      }),
    ];
    return {
      logs,
      activity: logs.flatMap(({ taskId, topic, tz, submits }) =>
        submits.map((s) => ({ taskId, topic, tz, at: s.at })),
      ),
    };
  };
  const moments = [0, 30, 31, 70, 71, 76, 90, 210, days(1), days(1) + 1];

  it.each([
    ["rising", moments],
    ["falling", moments.toReversed()],
  ])("gives %s moments the state of a log cut there", (_, asked) => {
    const learningAt = learningAsOf("ftn-p1", evidenceBefore(days(3)), now);
    const states = asked.map((minutes) => learningAt(at(minutes)));
    const cut = asked.map((minutes) =>
      learningAsOf("ftn-p1", evidenceBefore(minutes), at(minutes))(at(minutes)),
    );
    expect(states).toEqual(cut);
  });

  it("reads the log once", () => {
    vi.mocked(eventsOf).mockClear();
    const learningAt = learningAsOf("ftn-p1", evidenceBefore(days(3)), now);
    for (const minutes of moments) learningAt(at(minutes));
    expect(eventsOf).toHaveBeenCalledOnce();
  });
});
