import "server-only";
import { nextTasks, startOf } from "@/features/bank/queue/queue";
import { getTaskStatuses } from "@/features/progress/task-statuses";
import { getProfileId } from "@/server/profile";

export async function loadPersonal(examId: string, topic: string) {
  const profileId = await getProfileId();
  const [statuses, starts] = await Promise.all([
    getTaskStatuses(profileId),
    nextTasks(profileId, examId, [topic]),
  ]);
  return { statuses, pick: startOf(starts, topic, "bank_tab") };
}
