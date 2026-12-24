"use server";

import { z } from "zod";
import { zfd } from "zod-form-data";
import { maxAnswerLength, maxReportLength, reportKinds } from "@/db/columns";
import { maxParts } from "@/features/catalog/answer/parts";
import { examPathSchema } from "@/features/catalog/exams";
import { taskFacts, taskIdSchema } from "@/features/catalog/tasks";
import {
  factsAt,
  keepSession,
} from "@/features/practice/session/task-sessions";
import { getSittingState } from "@/features/progress/sitting";
import { getTaskStatuses } from "@/features/progress/task-statuses";
import { timeZoneSchema } from "@/lib/time-zone";
import { actionClient } from "@/server/action-client";
import { track } from "@/server/analytics";
import { refreshPage } from "@/server/release";
import { attemptFacts, submitAnswer } from "./answer/answers";
import {
  answerSubmitted,
  helpRevealed,
  taskIntent,
  taskOpened,
  taskReported,
  taskResumed,
  taskSkipped,
} from "./practice-events";
import { saveReport } from "./report/reports";
import { recordReveal, revealOwner, revealPartSchema } from "./reveal/reveals";
import { recordSkip } from "./session/skips";

function trackOpening(
  profileId: string,
  examId: string,
  taskId: string,
  session: Awaited<ReturnType<typeof keepSession>>,
  previous?: string,
  intent?: z.output<typeof taskIntent>,
) {
  if (!session.created) return;
  if (previous && !intent)
    return track(
      taskResumed,
      {
        task_id: taskId,
        task_session_id: session.id,
        previous_task_session_id: previous,
      },
      { profileId },
    );
  return track(
    taskOpened,
    async () => ({
      ...taskFacts(examId, taskId),
      task_session_id: session.id,
      session_kind: session.kind,
      ...(intent ?? { via: "direct" }),
      status_before:
        (await getTaskStatuses(profileId, [taskId])).get(taskId) ?? "new",
    }),
    { profileId },
  );
}

export const checkAnswer = actionClient
  .inputSchema(
    z.object({
      taskId: taskIdSchema,
      answers: z.array(z.string().max(maxAnswerLength)).max(maxParts),
      sessionId: z.uuid().optional(),
      clientId: z.uuid(),
      exam: examPathSchema,
    }),
  )
  .action(
    async ({
      parsedInput: { taskId, answers, sessionId, clientId, exam },
      ctx: { profileId },
    }) => {
      const submitted = await submitAnswer(profileId, {
        taskId,
        answers,
        sessionId,
        clientId,
      });
      if ("sitting" in submitted) return { sitting: submitted.sitting };
      const { session, attempt, outcomes, problems, reasons, correct } =
        submitted;
      await trackOpening(profileId, exam, taskId, session, sessionId);
      if (attempt)
        await track(
          answerSubmitted,
          async () => ({
            ...(await attemptFacts(profileId, exam, attempt)),
            reasons,
            context: "practice",
          }),
          { profileId },
        );
      await refreshPage();
      return { outcomes, problems, correct, sessionId: session.id };
    },
  );

export const saveReveal = actionClient
  .inputSchema(
    z.object({
      id: z.uuid().optional(),
      taskId: taskIdSchema,
      part: revealPartSchema,
      owner: revealOwner,
      exam: examPathSchema,
    }),
  )
  .action(async ({ parsedInput: { exam, ...opening }, ctx: { profileId } }) => {
    const recorded = await recordReveal(profileId, opening);
    if (!recorded) return;
    const { session, reveal } = recorded;
    const { taskId, owner } = opening;
    const test = "testSessionId" in owner ? owner.testSessionId : undefined;
    const previous = "sessionId" in owner ? owner.sessionId : undefined;
    await trackOpening(profileId, exam, taskId, session, previous);
    if (reveal)
      await track(
        helpRevealed,
        async () => ({
          ...(await factsAt(
            profileId,
            exam,
            taskId,
            session.id,
            reveal.createdAt,
          )),
          context: test ? "review" : "practice",
          part: reveal.part,
          test_session_id: test,
        }),
        { profileId },
      );
    return session.id;
  });

export const syncTaskSession = actionClient
  .inputSchema(
    z.object({
      taskId: taskIdSchema,
      sessionId: z.uuid().optional(),
      tz: timeZoneSchema,
      exam: examPathSchema,
      intent: z
        .unknown()
        .transform((value) => taskIntent.safeParse(value).data)
        .optional(),
    }),
  )
  .action(
    async ({
      parsedInput: { taskId, sessionId, tz, exam, intent },
      ctx: { profileId },
    }) => {
      const session = await keepSession(profileId, taskId, sessionId, tz);
      await trackOpening(profileId, exam, taskId, session, sessionId, intent);
      return {
        id: session.id,
        sitting: session.created
          ? await getSittingState(profileId, taskId)
          : undefined,
      };
    },
  );

export const saveSkip = actionClient
  .inputSchema(
    z.object({
      id: z.uuid().optional(),
      taskId: taskIdSchema,
      sessionId: z.uuid().optional(),
      exam: examPathSchema,
    }),
  )
  .action(async ({ parsedInput: { exam, ...skipped }, ctx: { profileId } }) => {
    const { taskId, sessionId } = skipped;
    const { session, skip } = await recordSkip(profileId, skipped);
    await trackOpening(profileId, exam, taskId, session, sessionId);
    if (skip)
      await track(
        taskSkipped,
        () => factsAt(profileId, exam, taskId, session.id, skip.createdAt),
        { profileId },
      );
    await refreshPage();
    return session.id;
  });

export const reportTask = actionClient
  .inputSchema(
    zfd.formData({
      id: z.uuid().optional(),
      taskId: taskIdSchema,
      kind: z.enum(reportKinds),
      message: z.string().trim().max(maxReportLength),
      exam: examPathSchema,
    }),
  )
  .action(async ({ parsedInput: { exam, ...report }, ctx: { profileId } }) => {
    if (!(await saveReport(profileId, report))) return;
    await track(
      taskReported,
      {
        ...taskFacts(exam, report.taskId),
        kind: report.kind,
        has_message: report.message.length > 0,
        message_len: report.message.length,
      },
      { profileId },
    );
  });
