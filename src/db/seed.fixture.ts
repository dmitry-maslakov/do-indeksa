import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { afterEach } from "vitest";
import { dayMs, secondMs } from "@/lib/dates";
import { db } from "@/server/db";
import {
  isRight,
  type PartOutcome,
  type SessionKind,
  type StoredReveal,
} from "./columns";
import {
  attempts,
  profiles,
  reports,
  reveals,
  session,
  skips,
  taskSessions,
  testSessions,
  user,
} from "./schema";

interface Visit {
  taskId: string;
  at?: Date;
  kind?: SessionKind;
  tz?: string;
  outcomes?: PartOutcome[];
  reveal?: StoredReveal;
  skipped?: boolean;
}

const seeded = { users: [] as string[], profiles: [] as string[] };

afterEach(async () => {
  const ids = seeded.profiles.splice(0);
  await db.delete(reports).where(inArray(reports.profileId, ids));
  await db.delete(profiles).where(inArray(profiles.id, ids));
  await db.delete(user).where(inArray(user.id, seeded.users.splice(0)));
});

export async function seedProfile(
  values: Partial<typeof profiles.$inferInsert> = {},
) {
  const id = randomUUID();
  await db.insert(profiles).values({ id, ...values });
  seeded.profiles.push(id);
  return id;
}

export async function seedUser() {
  const id = randomUUID();
  await db
    .insert(user)
    .values({ id, name: "Test", email: `${id}@example.test` });
  seeded.users.push(id);
  return id;
}

export async function seedSignIn(userId: string, expiresAt: Date) {
  const id = randomUUID();
  await db.insert(session).values({ id, token: id, userId, expiresAt });
  return id;
}

export async function seedVisit(
  profileId: string,
  {
    taskId,
    at = new Date(),
    kind = "first",
    tz,
    outcomes,
    reveal,
    skipped,
  }: Visit,
) {
  const sessionId = randomUUID();
  const event = (order: number) => ({
    profileId,
    taskId,
    sessionId,
    createdAt: new Date(at.getTime() + order * secondMs),
  });
  await db.insert(taskSessions).values({
    id: sessionId,
    profileId,
    taskId,
    kind,
    tz,
    startedAt: at,
    lastSeenAt: at,
  });
  if (outcomes)
    await db.insert(attempts).values({
      ...event(0),
      answers: outcomes.map(() => "1"),
      outcomes,
      correct: outcomes.every(isRight),
      difficulty: 1,
      keyRev: "seed",
      checker: 1,
    });
  if (reveal) await db.insert(reveals).values({ ...event(1), part: reveal });
  if (skipped) await db.insert(skips).values(event(2));
  return sessionId;
}

export async function seedTest(profileId: string, at = new Date()) {
  const id = randomUUID();
  await db.insert(testSessions).values({
    id,
    profileId,
    examId: "exam",
    kind: "curated",
    variantId: "variant",
    taskIds: ["eks-001"],
    startedAt: at,
    updatedAt: at,
    draft: { answers: [["7"]], visits: [] },
  });
  return id;
}

export const daysAgo = (days: number) => new Date(Date.now() - days * dayMs);

export const attemptsOf = (profileId: string) =>
  db.$count(attempts, eq(attempts.profileId, profileId));
