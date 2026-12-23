import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Client } from "pg";
import { describe, expect, it, vi } from "vitest";
import { attempts, taskSessions, testSessions } from "@/db/schema";
import { attemptsOf, seedProfile, seedTest } from "@/db/seed.fixture";
import { db } from "@/server/db";
import { getTest } from "./finished-tests";
import { dropDraft, finishTest, saveDraft } from "./test-sessions";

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

it("stores all answers of a test with one write per table", async () => {
  const profileId = await seedProfile();
  const query = vi.spyOn(Client.prototype, "query");
  const finished = await finishTest(
    profileId,
    examId,
    taken(randomUUID()),
    undefined,
  );
  const statements = query.mock.calls.map(([sent]) => JSON.stringify(sent));
  query.mockRestore();
  const written = statements.flatMap(
    (sent) => /(?:insert into|update) \\"(\w+)/.exec(sent)?.[1] ?? [],
  );
  expect(written).toEqual(["test_sessions", "task_sessions", "attempts"]);
  expect(finished).toMatchObject({
    attempted: [
      { task_id: "log-001", position: 1, visits: 1, reasons: ["value"] },
      { task_id: "eks-001", position: 2, visits: 0, duration_ms: 0 },
    ],
  });
  const rows = await db
    .select({
      task_id: attempts.taskId,
      answer_client_id: attempts.clientId,
      task_session_id: attempts.sessionId,
      answers: attempts.answers,
      outcomes: attempts.outcomes,
      correct: attempts.correct,
      checker: attempts.checker,
    })
    .from(attempts)
    .where(eq(attempts.profileId, profileId));
  expect(finished).toMatchObject({
    attempted: expect.arrayContaining(
      rows.map((row) => expect.objectContaining(row)),
    ),
  });
  expect(rows).toHaveLength(2);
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

it("stores the rules a test was finished under", async () => {
  const profileId = await seedProfile();
  const test = taken(randomUUID());
  await finishTest(profileId, examId, test, undefined);
  const read = await getTest(profileId, examId, test.id);
  expect(read?.test.rules).toEqual({
    weekly: false,
    places: {
      "log-001": { points: 6, minutes: 24 },
      "eks-001": { points: 6, minutes: 24 },
    },
  });
});

it("stores the rules of the exam a test was started in", async () => {
  const profileId = await seedProfile();
  const test = taken(randomUUID());
  await saveDraft(profileId, "etf-math", test);
  await finishTest(profileId, examId, test, undefined);
  const read = await getTest(profileId, examId, test.id);
  expect(read?.test.rules).toEqual({
    weekly: false,
    penalty: { wrong: { share: 0.2 }, blank: 0.5 },
    places: {
      "log-001": { points: 5, minutes: 15 },
      "eks-001": { points: 3, minutes: 15 },
    },
  });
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

const answering = (id: string, answers: string[][], revision?: number) => {
  const test = taken(id);
  return { ...test, draft: { ...test.draft, answers }, revision };
};

it("refuses a draft based on an older revision and returns the stored one", async () => {
  const profileId = await seedProfile();
  const id = randomUUID();
  const save = (answers: string[][], revision?: number) =>
    saveDraft(profileId, examId, answering(id, answers, revision));
  expect(await save([["7"], [""]], 0)).toMatchObject({ revision: 1 });
  expect(await save([["7"], ["2"]], 1)).toMatchObject({ revision: 2 });
  const before = await storedTest(id);
  const stale = {
    state: "stale",
    test: { id, revision: 2, draft: { answers: [["7"], ["2"]] } },
  };
  const old = answering(id, [["8"], [""]], 1);
  expect(await saveDraft(profileId, examId, old)).toMatchObject(stale);
  expect(await finishTest(profileId, examId, old, undefined)).toMatchObject(
    stale,
  );
  expect(await storedTest(id)).toEqual(before);
  expect(await save([["8"], ["2"]])).toMatchObject({
    state: "saved",
    revision: 3,
  });
  const latest = answering(id, [["8"], ["2"]], 3);
  expect(await finishTest(profileId, examId, latest, undefined)).toMatchObject({
    state: "finished",
  });
});

it("asks for a new id when the draft was dropped on another device", async () => {
  const profileId = await seedProfile();
  const test = answering(randomUUID(), [["7"], [""]], 0);
  await saveDraft(profileId, examId, test);
  await dropDraft(profileId, test.id);
  const old = { ...test, revision: 1 };
  expect(await saveDraft(profileId, examId, old)).toEqual({ state: "renew" });
  expect(await storedTest(test.id)).toMatchObject([{ draft: null }]);
});

describe("a test whose tasks changed places", () => {
  const order = ["log-001", "eks-001"];
  const oldOrder = order.toReversed();

  const inOldOrder = async () => {
    const profileId = await seedProfile();
    const test = answering(randomUUID(), [["2"], ["7"]]);
    await saveDraft(profileId, examId, test);
    await db
      .update(testSessions)
      .set({ taskIds: oldOrder })
      .where(eq(testSessions.id, test.id));
    return { profileId, test: { ...test, taskIds: oldOrder } };
  };

  it("is stored in the present order with each answer under its task", async () => {
    const { profileId, test } = await inOldOrder();
    expect(await saveDraft(profileId, examId, test)).toMatchObject({
      state: "saved",
      answered: [],
    });
    expect(await storedTest(test.id)).toMatchObject([
      {
        taskIds: order,
        draft: { answers: [["7"], ["2"]], visits: [{ task: 1 }] },
      },
    ]);
  });

  it("is graded by task and finished once", async () => {
    const { profileId, test } = await inOldOrder();
    const finish = () => finishTest(profileId, examId, test, undefined);
    expect(await finish()).toMatchObject({
      state: "finished",
      facts: { answered: 2, correct: 1 },
    });
    expect(await answersIn(test.id)).toEqual([["2"], ["7"]]);
    expect(await finish()).toEqual({ state: "reviewed" });
  });

  it("keeps the order it was started in when the variant has other tasks", async () => {
    const { profileId, test } = await inOldOrder();
    const taskIds = ["eks-001", "vek-002"];
    await db
      .update(testSessions)
      .set({ taskIds })
      .where(eq(testSessions.id, test.id));
    await saveDraft(profileId, examId, { ...test, taskIds });
    expect(await storedTest(test.id)).toMatchObject([
      { taskIds, draft: { answers: [["2"], ["7"]] } },
    ]);
  });

  it("keeps stored answers of tasks that the sent draft does not have", async () => {
    const { profileId, test } = await inOldOrder();
    const sent = { ...test, taskIds: ["eks-001", "vek-002"] };
    sent.draft = { ...test.draft, answers: [["3"], ["5"]] };
    await saveDraft(profileId, examId, sent);
    expect(await storedTest(test.id)).toMatchObject([
      { taskIds: order, draft: { answers: [["7"], ["3"]] } },
    ]);
  });
});
