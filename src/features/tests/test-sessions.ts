import "server-only";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { clamp, isEqual, sumBy } from "es-toolkit";
import { cache } from "react";
import { z } from "zod";
import type { TestRules } from "@/db/columns";
import { attempts, taskSessions, testSessions } from "@/db/schema";
import { testDraft, type Visit } from "@/db/test-draft";
import { checkerVersion } from "@/features/catalog/checker";
import { maxPlaces, testForm } from "@/features/catalog/exams";
import type { AnswerForm } from "@/features/catalog/forms";
import { maxParts } from "@/features/catalog/parts";
import { getTask } from "@/features/catalog/tasks";
import { verdictOf } from "@/features/practice/answer/verdicts";
import {
  getVariant,
  isVariant,
  minutesOf,
  slotsOf,
} from "@/features/variants/variants";
import { db } from "@/server/db";
import { gradeTest } from "./grade";
import { review } from "./review";
import {
  answeredCount,
  arrange,
  elapsedMs,
  hasNewAnswers,
  isAnswered,
  isLeft,
  overtimeAt,
  overtimeMs,
  type TestTiming,
} from "./state";
import { currentRules } from "./test-rules";

export const testInput = z.object({
  id: z.uuid(),
  variantId: z.string().refine(isVariant),
  startedAt: z.number().int(),
  draft: testDraft({ tasks: maxPlaces, parts: maxParts }),
  revision: z.int32().optional(),
  taskIds: z.array(z.string()).max(maxPlaces).optional(),
});

export type TestInput = z.infer<typeof testInput>;

export type UnfinishedTest = Required<TestInput> & { updatedAt: number };

const nextRevision = sql`${testSessions.revision} + 1`;

function variantOf(examId: string, variantId: string) {
  const variant = getVariant(examId, variantId);
  if (!variant) throw new Error(`unknown variant ${variantId}`);
  return variant;
}

type StoredTest = Pick<
  typeof testSessions.$inferSelect,
  "draft" | "examId" | "taskIds" | "variantId"
>;

async function storedTest(
  executor: Pick<typeof db, "select">,
  profileId: string,
  id: string,
): Promise<StoredTest | undefined> {
  const [stored] = await executor
    .select({
      draft: testSessions.draft,
      examId: testSessions.examId,
      taskIds: testSessions.taskIds,
      variantId: testSessions.variantId,
    })
    .from(testSessions)
    .where(and(eq(testSessions.id, id), eq(testSessions.profileId, profileId)));
  return stored;
}

const hasSameTasks = (a: string[], b: string[]) =>
  isEqual(a.toSorted(), b.toSorted());

function placed(examId: string, test: TestInput, stored?: StoredTest) {
  const variant = variantOf(examId, test.variantId);
  const sent = test.taskIds;
  if (!sent) return { ...test, taskIds: stored?.taskIds ?? variant.taskIds };
  const known = [variant.taskIds, stored?.taskIds ?? []];
  const taskIds =
    known.find((ids) => hasSameTasks(ids, sent)) ?? variant.taskIds;
  const { answers, visits } = arrange(test.draft, sent, taskIds);
  const before =
    stored?.draft && arrange(stored.draft, stored.taskIds, taskIds);
  const draft = {
    answers: answers.map((parts, i) =>
      sent.includes(taskIds[i] ?? "") ? parts : (before?.answers[i] ?? parts),
    ),
    visits,
  };
  return { ...test, taskIds, draft };
}

type PlacedTest = ReturnType<typeof placed>;

const upsert = (
  executor: Pick<typeof db, "insert">,
  profileId: string,
  examId: string,
  { id, variantId, startedAt, taskIds, draft, revision }: PlacedTest,
  set: Partial<typeof testSessions.$inferInsert>,
) => {
  const variant = variantOf(examId, variantId);
  const now = new Date();
  return executor
    .insert(testSessions)
    .values({
      id,
      profileId,
      examId,
      kind: variant.kind,
      variantId,
      taskIds,
      startedAt: new Date(Math.min(startedAt, now.getTime())),
      draft,
      revision: 1,
      ...set,
    })
    .onConflictDoUpdate({
      target: testSessions.id,
      set: {
        taskIds,
        draft,
        updatedAt: now,
        revision: nextRevision,
        ...set,
      },
      setWhere: and(
        eq(testSessions.profileId, profileId),
        isNull(testSessions.finishedAt),
        revision === undefined
          ? undefined
          : eq(testSessions.revision, revision),
      ),
    })
    .returning({
      examId: testSessions.examId,
      kind: testSessions.kind,
      variantId: testSessions.variantId,
      startedAt: testSessions.startedAt,
      taskIds: testSessions.taskIds,
      revision: testSessions.revision,
    });
};

const unfinished = ({
  draft,
  startedAt,
  updatedAt,
  ...row
}: typeof testSessions.$inferSelect): UnfinishedTest | undefined =>
  draft
    ? {
        id: row.id,
        variantId: row.variantId,
        startedAt: startedAt.getTime(),
        updatedAt: updatedAt.getTime(),
        revision: row.revision,
        taskIds: row.taskIds,
        draft,
      }
    : undefined;

async function refusalOf(
  executor: Pick<typeof db, "select">,
  profileId: string,
  { id, taskIds, draft }: PlacedTest,
) {
  const rows = await executor
    .select({
      test: testSessions,
      taskId: attempts.taskId,
      answers: attempts.answers,
    })
    .from(testSessions)
    .leftJoin(taskSessions, eq(taskSessions.testSessionId, testSessions.id))
    .leftJoin(attempts, eq(attempts.sessionId, taskSessions.id))
    .where(and(eq(testSessions.id, id), eq(testSessions.profileId, profileId)));
  const own = rows[0]?.test;
  const test = own && unfinished(own);
  if (test) return { state: "stale", test } as const;
  const answersOf = new Map(rows.map((row) => [row.taskId, row.answers]));
  const finished =
    own?.finishedAt && own.taskIds.map((taskId) => answersOf.get(taskId));
  const renew =
    !finished ||
    hasNewAnswers(arrange(draft, taskIds, own.taskIds).answers, finished);
  return { state: renew ? "renew" : "reviewed" } as const;
}

export async function saveDraft(
  profileId: string,
  examId: string,
  input: TestInput,
) {
  const row = await storedTest(db, profileId, input.id);
  const test = placed(examId, input, row);
  const before = row?.draft && arrange(row.draft, row.taskIds, test.taskIds);
  const [stored] = await upsert(db, profileId, examId, test, {});
  if (!stored) return refusalOf(db, profileId, test);
  const answered = test.draft.answers.flatMap((answers, index) => {
    const taskId = stored.taskIds[index];
    const changed = !isEqual(answers, before?.answers[index]);
    return taskId && changed && isAnswered(answers)
      ? [{ taskId, position: index + 1, answers }]
      : [];
  });
  return {
    state: "saved",
    examId: stored.examId,
    kind: stored.kind,
    revision: stored.revision,
    answered,
  } as const;
}

type GradedTest = ReturnType<typeof gradeTest>;

function sessionsOf(
  visits: Visit[],
  graded: GradedTest,
  startedAt: number,
  now: number,
) {
  const visited = visits.flatMap((visit) => {
    const taskId = graded[visit.task]?.taskId;
    if (!taskId) return [];
    const start = clamp(visit.startedAt, startedAt, now);
    const end = clamp(visit.endedAt, start, now);
    return [{ id: crypto.randomUUID(), task: visit.task, taskId, start, end }];
  });
  const unvisited = graded.flatMap(({ taskId, answered }, task) =>
    answered && !visited.some((s) => s.task === task)
      ? [{ id: crypto.randomUUID(), task, taskId, start: now, end: now }]
      : [],
  );
  return [...visited, ...unvisited];
}

function attemptsOf(
  graded: GradedTest,
  sessions: ReturnType<typeof sessionsOf>,
  visits: Visit[],
  form: AnswerForm,
  now: number,
) {
  return graded.flatMap((g, index) => {
    const task = getTask(g.taskId, form);
    const seen = sessions.filter((s) => s.task === index);
    const session = seen.at(-1);
    if (!g.answered || !task || !session) return [];
    const { taskId, answers, outcomes, correct } = g;
    const row = {
      clientId: crypto.randomUUID(),
      taskId,
      sessionId: session.id,
      answers,
      outcomes,
      correct,
      difficulty: task.difficulty,
      keyRev: task.keyRev,
      checker: checkerVersion,
    };
    const facts = {
      task_id: taskId,
      task_session_id: session.id,
      since_open_ms: now - session.start,
      answer_client_id: row.clientId,
      correct,
      verdict: verdictOf(outcomes),
      outcomes,
      answers,
      reasons: g.reasons,
      checker: checkerVersion,
      position: index + 1,
      visits: visits.filter((v) => v.task === index).length,
      duration_ms: sumBy(seen, (s) => s.end - s.start),
    };
    return [{ row, facts }];
  });
}

function finishedFacts(
  id: string,
  stored: Pick<
    typeof testSessions.$inferSelect,
    "examId" | "kind" | "variantId"
  >,
  timing: TestTiming,
  graded: GradedTest,
  rules: TestRules,
  now: number,
) {
  const answered = graded.filter((g) => g.answered);
  const { score, max, correct } = review(
    slotsOf(
      stored.examId,
      graded.map((g) => g.taskId),
      rules,
    ),
    answered,
  );
  const overtime = overtimeAt(timing, now);
  return {
    test_session_id: id,
    variant_id: stored.variantId,
    variant_kind: stored.kind,
    tasks: graded.length,
    minutes: timing.minutes,
    weekly: rules.weekly,
    answered: answered.length,
    correct,
    score,
    max_points: max,
    elapsed_ms: elapsedMs(timing, now),
    overtime,
    overtime_ms: overtime ? overtimeMs(timing, now) : undefined,
    unanswered: graded.flatMap((g, i) => (g.answered ? [] : [i + 1])),
    visits: timing.visits.length,
    positions_visited: new Set(timing.visits.map((v) => v.task)).size,
  };
}

export async function finishTest(
  profileId: string,
  examId: string,
  input: TestInput,
  tz: string | undefined,
) {
  const now = Date.now();
  const result = await db.transaction(async (tx) => {
    const row = await storedTest(tx, profileId, input.id);
    const test = placed(examId, input, row);
    const finishedAt = new Date(now);
    const rules = currentRules({
      examId: row?.examId ?? examId,
      variantId: row?.variantId ?? test.variantId,
      taskIds: test.taskIds,
      finishedAt,
    });
    const [stored] = await upsert(tx, profileId, examId, test, {
      draft: null,
      finishedAt,
      rules,
    });
    if (!stored) return refusalOf(tx, profileId, test);
    const startedAt = stored.startedAt.getTime();
    const minutes = minutesOf(stored.examId, stored);
    const form = testForm(stored.examId);
    const { visits, answers } = test.draft;
    const graded = gradeTest(
      stored.taskIds.map((taskId) => {
        const task = getTask(taskId, form);
        return {
          taskId,
          check: task?.check ?? [],
          choice: task?.choice ?? null,
        };
      }),
      answers,
    );
    const sessions = sessionsOf(visits, graded, startedAt, now);
    if (sessions.length > 0)
      await tx.insert(taskSessions).values(
        sessions.map((s) => ({
          id: s.id,
          profileId,
          taskId: s.taskId,
          testSessionId: test.id,
          kind: "mock" as const,
          tz,
          startedAt: new Date(s.start),
          lastSeenAt: new Date(s.end),
        })),
      );
    const attempted = attemptsOf(graded, sessions, visits, form, now);
    if (attempted.length > 0)
      await tx
        .insert(attempts)
        .values(attempted.map(({ row }) => ({ ...row, profileId })));
    return {
      state: "finished",
      stored,
      timing: { startedAt, minutes, visits },
      graded,
      rules,
      attempted,
    } as const;
  });
  if (result.state !== "finished") return result;
  const { state, stored, timing, graded, rules, attempted } = result;
  return {
    state,
    examId: stored.examId,
    facts: finishedFacts(input.id, stored, timing, graded, rules, now),
    attempted: attempted.map(({ facts }) => facts),
  };
}

export const getUnfinishedTest = cache(
  async (
    profileId: string,
    examId: string,
    variantId: string,
  ): Promise<UnfinishedTest | undefined> => {
    const [row] = await db
      .select()
      .from(testSessions)
      .where(
        and(
          eq(testSessions.profileId, profileId),
          isNull(testSessions.finishedAt),
          eq(testSessions.examId, examId),
          eq(testSessions.variantId, variantId),
        ),
      )
      .orderBy(desc(testSessions.updatedAt))
      .limit(1);
    const test = row && unfinished(row);
    if (!test) return undefined;
    const activity = { updatedAt: test.updatedAt, visits: test.draft.visits };
    const empty = answeredCount(test.draft) === 0;
    return empty && isLeft(activity, Date.now()) ? undefined : test;
  },
);

export async function dropDraft(profileId: string, id: string) {
  await db
    .update(testSessions)
    .set({ draft: null, updatedAt: new Date(), revision: nextRevision })
    .where(
      and(
        eq(testSessions.id, id),
        eq(testSessions.profileId, profileId),
        isNull(testSessions.finishedAt),
      ),
    );
}
