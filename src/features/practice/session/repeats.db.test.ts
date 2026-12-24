import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { reports, reveals, skips } from "@/db/schema";
import { seedProfile, seedVisit } from "@/db/seed.fixture";
import { db } from "@/server/db";
import { saveReport } from "../report/reports";
import { recordReveal } from "../reveal/reveals";
import { recordSkip } from "./skips";

const taskId = "eks-001";

async function seedSitting() {
  const profileId = await seedProfile();
  const sessionId = await seedVisit(profileId, { taskId });
  return { profileId, sessionId, id: randomUUID() };
}

const records = [
  {
    name: "a hint",
    table: reveals,
    record: async (profileId: string, id: string, sessionId?: string) => {
      const owner = { sessionId };
      const sent = await recordReveal(profileId, {
        id,
        taskId,
        part: 0,
        owner,
      });
      return { session: sent?.session.id, stored: sent?.reveal !== undefined };
    },
  },
  {
    name: "a skip",
    table: skips,
    record: async (profileId: string, id: string, sessionId?: string) => {
      const sent = await recordSkip(profileId, { id, taskId, sessionId });
      return { session: sent.session.id, stored: sent.skip !== undefined };
    },
  },
];

describe.each(records)("$name sent twice", ({ table, record }) => {
  const sessionIdsOf = async (profileId: string) =>
    (
      await db
        .select({ id: table.sessionId })
        .from(table)
        .where(eq(table.profileId, profileId))
    ).map(({ id }) => id);

  it("is stored once in the session it names", async () => {
    const { profileId, sessionId, id } = await seedSitting();
    const sent = await Promise.all([
      record(profileId, id, sessionId),
      record(profileId, id, sessionId),
    ]);
    expect(sent.map(({ session }) => session)).toEqual([sessionId, sessionId]);
    expect(sent.filter(({ stored }) => stored)).toHaveLength(1);
    expect(await sessionIdsOf(profileId)).toEqual([sessionId]);
  });

  it("keeps the session it opened when no reply came", async () => {
    const profileId = await seedProfile();
    const id = randomUUID();
    const [first, second] = await Promise.all([
      record(profileId, id),
      record(profileId, id),
    ]);
    expect(second.session).toBe(first.session);
    expect(await sessionIdsOf(profileId)).toEqual([first.session]);
  });

  it("moves to the session the page has now", async () => {
    const { profileId, sessionId, id } = await seedSitting();
    await record(profileId, id);
    expect(await record(profileId, id, sessionId)).toEqual({
      session: sessionId,
      stored: false,
    });
    expect(await sessionIdsOf(profileId)).toEqual([sessionId]);
  });

  it("is stored for a second profile too", async () => {
    const [lost, kept] = [await seedProfile(), await seedProfile()];
    const id = randomUUID();
    await record(lost, id);
    const { session, stored } = await record(kept, id);
    expect(stored).toBe(true);
    expect(await sessionIdsOf(lost)).toHaveLength(1);
    expect(await sessionIdsOf(kept)).toEqual([session]);
  });
});

it("stores a report sent twice once", async () => {
  const profileId = await seedProfile();
  const report = {
    id: randomUUID(),
    taskId,
    kind: "answer",
    message: "",
  } as const;
  expect(await saveReport(profileId, report)).toBe(true);
  expect(await saveReport(profileId, report)).toBe(false);
  expect(await db.$count(reports, eq(reports.profileId, profileId))).toBe(1);
});
