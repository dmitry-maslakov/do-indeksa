import "server-only";
import { isRight } from "@/db/columns";
import { attempts } from "@/db/schema";
import {
  checkerVersion,
  gradeTask,
  refusalOf,
} from "@/features/catalog/checker";
import type { AnswerForm } from "@/features/catalog/forms";
import { getTask } from "@/features/catalog/tasks";
import {
  factsAt,
  liveSession,
} from "@/features/practice/session/task-sessions";
import { isLocked } from "@/features/progress/learning/sitting-state";
import { getSittingState } from "@/features/progress/sitting";
import { db } from "@/server/db";
import { verdictOf } from "./verdicts";

interface Answer {
  taskId: string;
  answers: string[];
  sessionId?: string;
  clientId: string;
}

export async function submitAnswer(
  profileId: string,
  { taskId, answers, sessionId, clientId }: Answer,
) {
  const task = getTask(taskId);
  if (!task) throw new Error(`unknown task ${taskId}`);

  const sitting = await getSittingState(profileId, taskId);
  if (isLocked(sitting)) return { sitting };

  const graded = gradeTask(task, answers);
  const outcomes = graded.map((g) => g.outcome);
  const problems = graded.map((g) => g.problem ?? null);
  const correct = outcomes.every(isRight);

  return db.transaction(async (tx) => {
    const session = await liveSession(tx, profileId, taskId, sessionId);
    const [attempt] = await tx
      .insert(attempts)
      .values({
        profileId,
        taskId,
        sessionId: session.id,
        clientId,
        answers,
        outcomes,
        correct,
        difficulty: task.difficulty,
        keyRev: task.keyRev,
        checker: checkerVersion,
      })
      .onConflictDoNothing({
        target: [attempts.profileId, attempts.clientId],
      })
      .returning();
    return { outcomes, problems, correct, session, attempt };
  });
}

export function gradedFacts(
  taskId: string,
  answers: string[],
  form?: AnswerForm,
) {
  const task = getTask(taskId, form);
  if (!task) throw new Error(`unknown task ${taskId}`);
  const graded = gradeTask(task, answers);
  const outcomes = graded.map((g) => g.outcome);
  return {
    correct: outcomes.every(isRight),
    verdict: verdictOf(outcomes),
    outcomes,
    answers,
    reasons: graded.map(refusalOf),
    checker: checkerVersion,
  };
}

export const attemptFacts = async (
  profileId: string,
  examId: string,
  attempt: typeof attempts.$inferSelect,
  form?: AnswerForm,
) => ({
  ...(await factsAt(
    profileId,
    examId,
    attempt.taskId,
    attempt.sessionId,
    attempt.createdAt,
    form,
  )),
  answer_client_id: attempt.clientId,
  correct: attempt.correct,
  verdict: verdictOf(attempt.outcomes),
  outcomes: attempt.outcomes,
  answers: attempt.answers,
  reasons: gradedFacts(attempt.taskId, attempt.answers, form).reasons,
  checker: attempt.checker,
});
