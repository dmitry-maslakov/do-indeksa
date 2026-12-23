import { beforeEach, describe, expect, it } from "vitest";
import { decides, partOutcomes } from "@/db/columns";
import { seedProfile, seedVisit } from "@/db/seed.fixture";
import { hourMs, minuteMs } from "@/lib/dates";
import { getTaskLogs } from "./attempt-log";
import {
  getOutcomes,
  getTaskStatuses,
  getTouched,
  getVisitStatuses,
} from "./progress";

const tz = "Europe/Belgrade";

const visits: Omit<Parameters<typeof seedVisit>[1], "at">[] = [
  { taskId: "eks-001", outcomes: ["right"], tz },
  { taskId: "eks-002", outcomes: ["wrong"] },
  { taskId: "eks-003", reveal: "solution" },
  { taskId: "log-001", skipped: true },
  { taskId: "log-002", kind: "mock", reveal: "solution" },
  { taskId: "fun-002", kind: "retry", reveal: "solution", skipped: true },
  { taskId: "fun-003", outcomes: ["wrong"], reveal: "solution" },
  { taskId: "eks-001", kind: "retry", skipped: true },
];

const taskIds = [...new Set(visits.map((v) => v.taskId))];

let own: string;

beforeEach(async () => {
  const start = Date.now() - hourMs;
  own = await seedProfile();
  const other = await seedProfile();
  for (const [i, visit] of visits.entries())
    await seedVisit(own, { ...visit, at: new Date(start + i * minuteMs) });
  for (const taskId of taskIds)
    await seedVisit(other, {
      taskId,
      outcomes: [taskId === "eks-001" ? "wrong" : "right"],
      reveal: "answer",
      skipped: true,
    });
});

const statuses = [
  ["eks-001", "solved"],
  ["eks-002", "wrong"],
  ["fun-003", "wrong"],
];

it("reads the touches of the profile in the order they were made", async () => {
  const touched = await getTouched(own);
  expect(touched.touches.map((t) => t.taskId)).toEqual(
    visits.map((v) => v.taskId),
  );
  expect([...touched.statuses]).toEqual(statuses);
});

it("reads how the profile answered", async () => {
  expect([...(await getTaskStatuses(own))]).toEqual(statuses);
  expect([...(await getTaskStatuses(own, ["eks-002", "eks-003"]))]).toEqual([
    ["eks-002", "wrong"],
  ]);
});

it("gives a status to the answers that decide", async () => {
  const answers = partOutcomes.flatMap((first) =>
    partOutcomes.map((second) => [first, second]),
  );
  const profileId = await seedProfile();
  for (const outcomes of answers)
    await seedVisit(profileId, { taskId: outcomes.join(), outcomes });
  expect(new Set((await getTaskStatuses(profileId)).keys())).toEqual(
    new Set(answers.filter(decides).map((outcomes) => outcomes.join())),
  );
});

describe("the statuses of a visit", () => {
  it("tell what was done with each task", async () => {
    expect([...(await getVisitStatuses(own, taskIds, 0))]).toEqual([
      ["eks-001", "solved"],
      ["eks-002", "wrong"],
      ["eks-003", "revealed"],
      ["log-001", "skipped"],
      ["log-002", "opened"],
      ["fun-002", "revealed"],
      ["fun-003", "wrong"],
    ]);
  });

  it("cover only the given tasks since the start of the visit", async () => {
    expect([
      ...(await getVisitStatuses(own, ["log-001", "eks-001"], 0)),
    ]).toEqual([
      ["log-001", "skipped"],
      ["eks-001", "solved"],
    ]);
    expect([...(await getVisitStatuses(own, ["eks-001"], Date.now()))]).toEqual(
      [["eks-001", "opened"]],
    );
  });
});

it("reads the outcomes of practice in the order they happened", async () => {
  const outcomes = await getOutcomes(own, taskIds);
  expect(outcomes.map(({ taskId, result }) => [taskId, result])).toEqual([
    ["eks-001", "solved"],
    ["eks-002", "wrong"],
    ["eks-003", "revealed"],
    ["fun-002", "revealed"],
    ["fun-003", "wrong"],
    ["fun-003", "revealed"],
  ]);
});

it("logs every session of a task, a task only studied or skipped too", async () => {
  const logs = new Map((await getTaskLogs(own)).map((l) => [l.taskId, l]));
  expect(
    Object.fromEntries(
      [...logs.values()].map(({ taskId, submits, reveals, skips }) => [
        taskId,
        [submits.length, reveals.length, skips.length],
      ]),
    ),
  ).toEqual({
    "eks-001": [1, 0, 1],
    "eks-002": [1, 0, 0],
    "eks-003": [0, 1, 0],
    "log-001": [0, 0, 1],
    "log-002": [0, 1, 0],
    "fun-002": [0, 1, 1],
    "fun-003": [1, 1, 0],
  });
  expect(logs.get("eks-001")).toMatchObject({
    topic: "exponential-equations",
    tz,
  });
  expect(logs.get("eks-003")).toMatchObject({ tz: null });
});
