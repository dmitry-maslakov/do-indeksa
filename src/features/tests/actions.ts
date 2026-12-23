"use server";

import { examPathSchema, inExam, testForm } from "@/features/catalog/exams";
import { taskFacts } from "@/features/catalog/tasks";
import { gradedFacts } from "@/features/practice/answer/answers";
import {
  answerSaved,
  answerSubmitted,
} from "@/features/practice/practice-events";
import { redirect } from "@/i18n/navigation";
import { localeSchema } from "@/lib/page-query";
import { timeZoneSchema } from "@/lib/time-zone";
import { actionClient, knownProfileClient } from "@/server/action-client";
import { track } from "@/server/analytics";
import { refreshPage } from "@/server/release";
import { reviewHref } from "./review";
import { testFinished } from "./test-events";
import { dropDraft, finishTest, saveDraft, testInput } from "./test-sessions";

const newSessionFacts = {
  session_kind: "mock",
  attempts_before: 0,
  last_verdict: "none",
  hints_before: 0,
  solution_before: false,
  answer_before: false,
} as const;

export const saveTest = actionClient
  .inputSchema(testInput.extend({ exam: examPathSchema }))
  .action(async ({ parsedInput: { exam, ...test }, ctx: { profileId } }) => {
    const saved = await saveDraft(profileId, exam, test);
    if (saved.state !== "saved") return saved;
    const { state, revision, examId, kind, answered } = saved;
    const form = testForm(examId);
    for (const { taskId, position, answers } of answered)
      await track(
        answerSaved,
        async () => ({
          ...taskFacts(examId, taskId, form),
          ...gradedFacts(taskId, answers, form),
          test_session_id: test.id,
          position,
          variant_kind: kind,
        }),
        { profileId },
      );
    return { state, revision };
  });

export const discardTest = knownProfileClient
  .inputSchema(testInput.pick({ id: true }))
  .action(async ({ parsedInput: { id }, ctx: { profileId } }) => {
    if (profileId) await dropDraft(profileId, id);
  });

export const submitTest = actionClient
  .inputSchema(
    testInput.extend({
      tz: timeZoneSchema,
      locale: localeSchema,
      exam: examPathSchema,
    }),
  )
  .action(
    async ({
      parsedInput: { tz, locale, exam, ...test },
      ctx: { profileId },
    }) => {
      const finished = await finishTest(profileId, exam, test, tz);
      if (finished.state === "renew" || finished.state === "stale")
        return finished;
      const examId = finished.state === "finished" ? finished.examId : exam;
      if (finished.state === "finished") {
        await track(testFinished, finished.facts, { profileId });
        for (const facts of finished.attempted)
          await track(
            answerSubmitted,
            async () => ({
              ...taskFacts(examId, facts.task_id, testForm(examId)),
              ...newSessionFacts,
              ...facts,
              context: "test",
              test_session_id: test.id,
              variant_kind: finished.facts.variant_kind,
            }),
            { profileId },
          );
      }
      await refreshPage();
      redirect({ href: inExam(examId, reviewHref(test.id)), locale });
    },
  );
