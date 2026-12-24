import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import {
  attempts,
  profiles,
  reports,
  reveals,
  skips,
  taskSessions,
  testSessions,
} from "@/db/schema";
import {
  daysAgo,
  seedProfile,
  seedTest,
  seedUser,
  seedVisit,
} from "@/db/seed.fixture";
import { mergeGuest } from "./adopt";
import { db } from "./db";
import { profileIdsOf, tokenHashOf } from "./profile-store";

async function seedGuest() {
  const token = randomUUID();
  const id = await seedProfile({
    tokenHash: tokenHashOf(token),
    createdAt: daysAgo(3),
  });
  await seedVisit(id, {
    taskId: "eks-001",
    outcomes: ["wrong"],
    reveal: "hint1",
    skipped: true,
  });
  await seedTest(id);
  await db
    .insert(reports)
    .values({ taskId: "eks-001", kind: "other", message: "", profileId: id });
  return { id, token };
}

const profileOf = (id: string) =>
  db.select().from(profiles).where(eq(profiles.id, id));

const rowsOf = (profileId: string) =>
  Promise.all(
    [taskSessions, attempts, reveals, skips, testSessions, reports].map(
      (table) => db.$count(table, eq(table.profileId, profileId)),
    ),
  );

it("gives the guest profile to an account without one", async () => {
  const userId = await seedUser();
  const { id, token } = await seedGuest();
  expect(await mergeGuest(userId, token)).toEqual({
    outcome: "claimed",
    from: id,
    to: id,
    guestProgress: true,
    ownProgress: false,
    guestAgeDays: 3,
  });
  expect(await profileOf(id)).toMatchObject([{ userId, tokenHash: null }]);
  expect(await rowsOf(id)).toEqual([1, 1, 1, 1, 1, 1]);
});

it("moves the rows of the guest into the profile of the account", async () => {
  const userId = await seedUser();
  const own = await seedProfile({ userId });
  await seedVisit(own, { taskId: "eks-001" });
  const bystander = await seedGuest();
  const { id, token } = await seedGuest();
  expect(await mergeGuest(userId, token)).toEqual({
    outcome: "merged",
    from: id,
    to: own,
    guestProgress: true,
    ownProgress: false,
    guestAgeDays: 3,
  });
  expect(await profileOf(id)).toEqual([]);
  expect(await rowsOf(own)).toEqual([2, 1, 1, 1, 1, 1]);
  expect(await rowsOf(bystander.id)).toEqual([1, 1, 1, 1, 1, 1]);
});

it("merges a guest once when two requests do it together", async () => {
  const userId = await seedUser();
  const own = await seedProfile({ userId });
  const { id, token } = await seedGuest();
  const results = await Promise.all([
    mergeGuest(userId, token),
    mergeGuest(userId, token),
  ]);
  expect(results.filter(Boolean)).toHaveLength(1);
  expect(await profileOf(own)).toMatchObject([{ guestIds: [id] }]);
  expect(await rowsOf(own)).toEqual([1, 1, 1, 1, 1, 1]);
});

it("keeps the ids of all merged guests with the profile", async () => {
  const userId = await seedUser();
  const own = await seedProfile({ userId });
  const guests = [await seedGuest(), await seedGuest()];
  for (const { token } of guests) await mergeGuest(userId, token);
  expect(await profileOf(own)).toMatchObject([
    { guestIds: guests.map(({ id }) => id) },
  ]);
  expect(await profileIdsOf(userId)).toEqual([
    own,
    ...guests.map(({ id }) => id),
  ]);
});

it("takes over neither an account profile nor an unknown token", async () => {
  const userId = await seedUser();
  const token = randomUUID();
  const taken = await seedProfile({
    userId: await seedUser(),
    tokenHash: tokenHashOf(token),
  });
  const before = await profileOf(taken);
  expect(await mergeGuest(userId, token)).toBeUndefined();
  expect(await mergeGuest(userId, randomUUID())).toBeUndefined();
  expect(await profileOf(taken)).toEqual(before);
});
