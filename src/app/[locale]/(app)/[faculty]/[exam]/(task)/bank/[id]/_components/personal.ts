import "server-only";
import { loadQueue, nextTasks } from "@/features/bank/queue/queue";
import { getSittingState } from "@/features/progress/sitting";
import { getStuck } from "@/features/progress/student-learning";
import { getSolved } from "@/features/progress/task-statuses";
import { getSession } from "@/server/auth";
import { getProfileId } from "@/server/profile";

interface PersonalInput {
  examId: string;
  id: string;
  topic: string;
}

async function solvedBefore(profileId: string, id: string) {
  if (await getSession()) return undefined;
  const solved = await getSolved(profileId);
  return solved.filter((s) => s.taskId !== id).length + 1;
}

export async function loadPersonal({ examId, id, topic }: PersonalInput) {
  const profileId = await getProfileId();
  const [queue, starts, solved] = await Promise.all([
    loadQueue({ topic, profileId, examId, current: id }),
    nextTasks(profileId, examId),
    solvedBefore(profileId, id),
  ]);
  return {
    queue,
    starts: Object.fromEntries(
      Array.from(starts, ([topic, next]) => [topic, `/bank/${next.id}`]),
    ),
    solved,
  };
}

export async function loadSitting(examId: string, id: string) {
  const profileId = await getProfileId();
  const [state, stuck] = await Promise.all([
    getSittingState(profileId, id),
    getStuck(profileId, examId),
  ]);
  return { state, stuck };
}
