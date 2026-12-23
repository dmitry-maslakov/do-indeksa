import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { taskSessions } from "@/db/schema";
import { attemptsOf, seedProfile, seedVisit } from "@/db/seed.fixture";
import { secondMs } from "@/lib/dates";
import { db } from "@/server/db";
import { submitAnswer } from "./answers";

const taskId = "eks-001";

it("stores an answer sent twice once", async () => {
  const profileId = await seedProfile();
  const answer = { taskId, answers: ["7"], clientId: randomUUID() };
  const first = await submitAnswer(profileId, answer);
  expect(first).toMatchObject({
    correct: false,
    reasons: ["value"],
    attempt: { taskId },
  });
  expect(await submitAnswer(profileId, answer)).toMatchObject({
    correct: false,
    attempt: undefined,
  });
  expect(await attemptsOf(profileId)).toBe(1);
});

it("does not continue a task session of another profile", async () => {
  const [own, other] = [await seedProfile(), await seedProfile()];
  const at = new Date(Date.now() - 10 * secondMs);
  const sessionId = await seedVisit(other, { taskId, at });
  const submitted = await submitAnswer(own, {
    taskId,
    answers: ["7"],
    sessionId,
    clientId: randomUUID(),
  });
  expect(submitted).toMatchObject({ session: { created: true } });
  expect(
    await db
      .select({ lastSeenAt: taskSessions.lastSeenAt })
      .from(taskSessions)
      .where(eq(taskSessions.id, sessionId)),
  ).toEqual([{ lastSeenAt: at }]);
  expect(await attemptsOf(other)).toBe(0);
});
