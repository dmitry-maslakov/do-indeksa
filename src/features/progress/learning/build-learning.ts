import type { Task } from "content-collections";
import { memoize } from "es-toolkit";
import { servesExam } from "@/features/catalog/exam-content";
import { examDates, examOf, officialPapers } from "@/features/catalog/exams";
import { bankOf, tasks } from "@/features/catalog/tasks";
import { eventsOf } from "./knowledge/events";
import { knowledgeOf } from "./knowledge/observe";
import { examProfile } from "./knowledge/profile";
import { levelOf } from "./knowledge/task-value";
import { defaultPolicy } from "./policy";
import { taskHistory } from "./repeats/history";
import { tasksToday } from "./rhythm";
import type { Learning } from "./state";
import { topicStatus } from "./status/topic-status";
import type { TaskActivity, TaskLog } from "./types";

interface Evidence {
  logs: TaskLog[];
  activity: TaskActivity[];
}

const bankTask = (task: Task) => ({
  id: task.id,
  topic: task.topic,
  type: task.type,
  difficulty: task.difficulty,
  options: task.choice?.options.length ?? 0,
  many: task.choice?.many ?? false,
  parts: task.check.length,
});

const profileOf = memoize((examId: string) =>
  examProfile({
    topics: examOf(examId).topics,
    tasks: bankOf(examId).tasks.map(bankTask),
    otherTasks: tasks.filter((t) => !servesExam(examId, t)).map(bankTask),
    papers: officialPapers(examId),
    dates: examDates(examId),
  }),
);

const before = (logs: TaskLog[], at: number) =>
  logs.map((log) => ({
    ...log,
    submits: log.submits.filter((s) => s.at < at),
    reveals: log.reveals.filter((r) => r.at < at),
    skips: log.skips.filter((skipped) => skipped < at),
  }));

function buildLearning(
  examId: string,
  { logs, activity }: Evidence,
  now: number,
): Learning {
  const knowledge = knowledgeOf(
    profileOf(examId),
    eventsOf(logs, defaultPolicy.attemptGapMs),
  );
  const activityOf = Map.groupBy(activity, (a) => a.topic);
  const topics = [...knowledge.topics.keys()].map(
    (topic) =>
      [
        topic,
        {
          status: topicStatus(knowledge, topic, now),
          tasksToday: tasksToday(activityOf.get(topic) ?? [], now),
          level: levelOf(knowledge, topic, now),
        },
      ] as const,
  );
  const histories = logs.flatMap((log) => {
    const history = taskHistory(log, now);
    return history ? [[log.taskId, history] as const] : [];
  });
  return {
    topics: new Map(topics),
    tasks: new Map(histories),
    knowledge,
  };
}

export const learningAsOf = (examId: string, evidence: Evidence, now: number) =>
  memoize((moment: number) =>
    moment < now
      ? buildLearning(
          examId,
          {
            logs: before(evidence.logs, moment),
            activity: evidence.activity.filter((a) => a.at < moment),
          },
          moment,
        )
      : buildLearning(examId, evidence, now),
  );
