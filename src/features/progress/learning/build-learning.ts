import type { Task } from "content-collections";
import { memoize } from "es-toolkit";
import { servesExam } from "@/features/catalog/exam-content";
import { examDates, examOf, officialPapers } from "@/features/catalog/exams";
import { bankOf, tasks } from "@/features/catalog/tasks";
import { eventsOf } from "./knowledge/events";
import type { Knowledge } from "./knowledge/knowledge";
import { advance, startFold } from "./knowledge/observe";
import { examProfile } from "./knowledge/profile";
import { levelOf } from "./knowledge/task-value";
import { taskHistory } from "./repeats/history";
import { tasksToday } from "./rhythm";
import { attemptGapMs } from "./sittings";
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

const lastAt = ({ submits, reveals, skips }: TaskLog) =>
  Math.max(...[...submits, ...reveals].map((e) => e.at), ...skips);

const before = (log: TaskLog, at: number) => ({
  ...log,
  submits: log.submits.filter((s) => s.at < at),
  reveals: log.reveals.filter((r) => r.at < at),
  skips: log.skips.filter((skipped) => skipped < at),
});

export function learningAsOf(
  examId: string,
  { logs, activity }: Evidence,
  now: number,
) {
  const profile = profileOf(examId);
  const events = eventsOf(logs);
  const entries = logs.map((log) => ({
    log,
    last: lastAt(log),
    history: taskHistory(log, now),
  }));
  let fold = startFold(profile);
  let folded = 0;

  const knowledgeBefore = (end: number): Knowledge => {
    const count = events.filter((e) => e.at < end).length;
    if (count < folded) {
      fold = startFold(profile);
      folded = 0;
    }
    const { profile: shared, ...state } = advance(
      fold,
      events.slice(folded, count),
    );
    folded = count;
    return { ...structuredClone(state), profile: shared };
  };

  return memoize((asked: number): Learning => {
    const moment = Math.min(asked, now);
    const end = asked < now ? asked : Infinity;
    const knowledge = knowledgeBefore(end);
    const activityOf = Map.groupBy(
      activity.filter((a) => a.at < end),
      (a) => a.topic,
    );
    const topics = [...knowledge.topics.keys()].map(
      (topic) =>
        [
          topic,
          {
            status: topicStatus(knowledge, topic, moment),
            tasksToday: tasksToday(activityOf.get(topic) ?? [], moment),
            level: levelOf(knowledge, topic, moment),
          },
        ] as const,
    );
    const histories = entries.flatMap(({ log, last, history }) => {
      const known =
        end - last < attemptGapMs
          ? taskHistory(before(log, end), moment)
          : history;
      return known ? [[log.taskId, known] as const] : [];
    });
    return {
      topics: new Map(topics),
      tasks: new Map(histories),
      knowledge,
    };
  });
}
