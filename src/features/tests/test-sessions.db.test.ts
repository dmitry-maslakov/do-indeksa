import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { attempts, taskSessions, testSessions } from "@/db/schema";
import { attemptsOf, seedProfile, seedTest } from "@/db/seed.fixture";
import { db } from "@/server/db";
import { finishTest, saveDraft } from "./test-sessions";

const examId = "ftn-p1";

const taken = (id: string) => ({
  id,
  variantId: "set-log-001.eks-001",
  startedAt: Date.now(),
  draft: {
    answers: [["7"], ["2"]],
    visits: [{ task: 0, startedAt: Date.now(), endedAt: Date.now() }],
  },
});

const storedTest = (id: string) =>
  db.select().from(testSessions).where(eq(testSessions.id, id));

const answersIn = async (testSessionId: string) => {
  const rows = await db
    .select({ answers: attempts.answers })
    .from(attempts)
    .innerJoin(taskSessions, eq(taskSessions.id, attempts.sessionId))
    .where(eq(taskSessions.testSessionId, testSessionId))
    .orderBy(attempts.taskId);
  return rows.map(({ answers }) => answers);
};

it("gives two tests with the same visits their own task sessions", async () => {
  const profileId = await seedProfile();
  const first = taken(randomUUID());
  const second = { ...first, id: randomUUID() };
  for (const test of [first, second]) {
    await finishTest(profileId, examId, test, undefined);
    expect(await answersIn(test.id)).toEqual([["2"], ["7"]]);
  }
});

it("stores the answers of a test finished twice once", async () => {
  const profileId = await seedProfile();
  const test = taken(randomUUID());
  expect(await finishTest(profileId, examId, test, undefined)).toMatchObject({
    state: "finished",
    facts: { answered: 2, correct: 1 },
  });
  expect(await finishTest(profileId, examId, test, undefined)).toEqual({
    state: "reviewed",
  });
  expect(await attemptsOf(profileId)).toBe(2);
});

it("refuses only new answers to a finished test and leaves it as it was", async () => {
  const profileId = await seedProfile();
  const test = taken(randomUUID());
  const send = async (answers: string[][]) => {
    const sent = { ...test, draft: { ...test.draft, answers } };
    const saved = await saveDraft(profileId, examId, sent);
    const finished = await finishTest(profileId, examId, sent, undefined);
    return [saved.state, finished.state];
  };
  expect(await send([["7"], [""]])).toEqual(["saved", "finished"]);
  const before = await storedTest(test.id);
  expect(await send([["7"], [""]])).toEqual(["reviewed", "reviewed"]);
  expect(await send([[""], [""]])).toEqual(["reviewed", "reviewed"]);
  expect(await send([["7"], ["2"]])).toEqual(["renew", "renew"]);
  expect(await send([["8"], [""]])).toEqual(["renew", "renew"]);
  expect(await storedTest(test.id)).toEqual(before);
  expect(await answersIn(test.id)).toEqual([["7"]]);
});

it("asks for a new id and leaves a test of another profile as it was", async () => {
  const [own, other] = [await seedProfile(), await seedProfile()];
  const id = await seedTest(other);
  const before = await storedTest(id);
  const refusal = { state: "renew" };
  expect(await saveDraft(own, examId, taken(id))).toEqual(refusal);
  expect(await finishTest(own, examId, taken(id), undefined)).toEqual(refusal);
  expect(await storedTest(id)).toEqual(before);
  expect(await attemptsOf(own)).toBe(0);
});
