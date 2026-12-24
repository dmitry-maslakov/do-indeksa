import { readFile } from "node:fs/promises";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { decides, partOutcomes } from "@/db/columns";
import { attempts } from "@/db/schema";
import { seedProfile, seedVisit } from "@/db/seed.fixture";
import { hourMs, minuteMs } from "@/lib/dates";
import { db } from "@/server/db";
import { getTaskLogs } from "./attempt-log";
import { getTaskOutcomes, getTaskStats } from "./task-stats";
import {
  getOutcomes,
  getTaskStatuses,
  getTouches,
  getVisitStatuses,
} from "./task-statuses";

const tz = "Europe/Belgrade";

type Visit = Omit<Parameters<typeof seedVisit>[1], "at">;

const visits: Visit[] = [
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
  const touches = await getTouches(own);
  expect(touches.map((t) => t.taskId)).toEqual(visits.map((v) => v.taskId));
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

describe("the migration of answers given after a shown solution", () => {
  const right = { outcomes: ["right" as const] };

  const histories: Record<string, [number, Omit<Visit, "taskId">][]> = {
    "eks-001": [
      [0, { outcomes: ["wrong"] }],
      [3, { reveal: "answer" }],
      [5, right],
    ],
    "eks-002": [
      [0, { reveal: "solution" }],
      [50, { skipped: true }],
      [100, right],
    ],
    "eks-003": [[0, { ...right, reveal: "solution" }]],
    "fun-002": [
      [0, { reveal: "answer" }],
      [61, right],
    ],
    "fun-003": [
      [0, { reveal: "hint1" }],
      [5, right],
    ],
    "log-001": [
      [0, { kind: "mock", reveal: "solution" }],
      [5, right],
    ],
    "log-002": [
      [0, { reveal: "solution" }],
      [5, { kind: "mock", ...right }],
    ],
    "log-003": [
      [0, { reveal: "answer" }],
      [5, { outcomes: ["empty"] }],
    ],
  };

  const start = Date.now() - 3 * hourMs;

  const migrate = async () => {
    const file = await readFile("drizzle/0034_after_shown.sql", "utf8");
    const update = file.split("--> statement-breakpoint").at(-1);
    return db.execute(sql.raw(update ?? ""));
  };

  let profileId: string;

  beforeEach(async () => {
    profileId = await seedProfile();
    for (const [taskId, history] of Object.entries(histories))
      for (const [minutes, visit] of history) {
        const at = new Date(start + minutes * minuteMs);
        await seedVisit(profileId, { taskId, at, ...visit });
      }
    await migrate();
  });

  it("marks only those answers", async () => {
    const marked = await db
      .select({ taskId: attempts.taskId, at: attempts.createdAt })
      .from(attempts)
      .where(eq(attempts.afterShown, true))
      .orderBy(attempts.taskId);
    expect(marked).toEqual([
      { taskId: "eks-001", at: new Date(start + 5 * minuteMs) },
      { taskId: "eks-002", at: new Date(start + 100 * minuteMs) },
    ]);
  });

  it("takes them out of the statuses and statistics", async () => {
    const solved = ["eks-003", "fun-002", "fun-003", "log-001", "log-002"];
    expect([...(await getTaskStatuses(profileId))]).toEqual([
      ["eks-001", "wrong"],
      ...solved.map((taskId) => [taskId, "solved"]),
    ]);
    const answered = ["eks-001", ...solved];
    const ids = (rows: { taskId: string }[]) =>
      rows.map((row) => row.taskId).toSorted();
    expect(ids(await getTaskStats(profileId))).toEqual(answered);
    expect(ids(await getTaskOutcomes(profileId, new Date(start)))).toEqual(
      answered,
    );
  });
});
