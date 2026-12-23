import { Client } from "pg";
import { expect, it, vi } from "vitest";
import { seedProfile, seedVisit } from "@/db/seed.fixture";
import { hourMs, minuteMs } from "@/lib/dates";
import { keepSession } from "./task-sessions";

const taskId = "eks-001";

type Visit = Omit<Parameters<typeof seedVisit>[1], "taskId" | "at">;

const before = (ms: number, visit: Visit) => ({
  taskId,
  at: new Date(Date.now() - ms),
  ...visit,
});

const open = (profileId: string, sessionId?: string) =>
  keepSession(profileId, taskId, sessionId, undefined);

it.each([
  { name: "a task without events", visits: [], kind: "first" },
  {
    name: "a hint five hours ago",
    visits: [before(5 * hourMs, { reveal: "hint1" })],
    kind: "first",
  },
  {
    name: "only an answer without a value",
    visits: [before(5 * hourMs, { outcomes: ["empty"] })],
    kind: "first",
  },
  {
    name: "a wrong answer three hours ago",
    visits: [before(3 * hourMs, { outcomes: ["wrong"] })],
    kind: "retry",
  },
  {
    name: "an opened solution three hours ago",
    visits: [before(3 * hourMs, { reveal: "solution" })],
    kind: "retry",
  },
  {
    name: "a wrong answer and a skip in the last hour of the first attempt",
    visits: [
      before(3 * hourMs, { outcomes: ["wrong"] }),
      before(30 * minuteMs, { skipped: true }),
    ],
    kind: "first",
  },
  {
    name: "a right answer in a test three minutes ago",
    visits: [before(3 * minuteMs, { kind: "mock", outcomes: ["right"] })],
    kind: "retry",
  },
])("opens a $kind session after $name", async ({ visits, kind }) => {
  const profileId = await seedProfile();
  for (const visit of visits) await seedVisit(profileId, visit);
  expect(await open(profileId)).toMatchObject({ kind, created: true });
});

it("leaves out the events of other profiles and tasks", async () => {
  const [own, other] = [await seedProfile(), await seedProfile()];
  const worked = before(3 * hourMs, { outcomes: ["wrong"] });
  await seedVisit(other, worked);
  await seedVisit(own, { ...worked, taskId: "eks-002" });
  expect(await open(own)).toMatchObject({ kind: "first" });
});

it("reads the events of a task with one query", async () => {
  const profileId = await seedProfile();
  await seedVisit(profileId, before(3 * hourMs, { outcomes: ["wrong"] }));
  const query = vi.spyOn(Client.prototype, "query");
  await open(profileId);
  expect(query).toHaveBeenCalledTimes(2);
});

it("keeps a live session", async () => {
  const profileId = await seedProfile();
  const { id, kind } = await open(profileId);
  expect(await open(profileId, id)).toEqual({ id, kind, created: false });
});
