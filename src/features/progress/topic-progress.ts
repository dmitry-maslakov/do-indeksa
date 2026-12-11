import { maxBy } from "es-toolkit";
import type { SuggestionReason } from "@/db/columns";
import type { Knowledge } from "./learning/knowledge/knowledge";
import { freshTasks, taskValue } from "./learning/knowledge/task-value";
import { isDue } from "./learning/repeats/history";
import type { Learning } from "./learning/state";
import { type TopicStatus, topicStatus } from "./learning/status/topic-status";

export interface Suggestion {
  topic: string;
  reason: SuggestionReason;
}

interface Offer {
  taskId: string;
  repeat: boolean;
}

const busyDay = 10;

const busyShare = 0.5;

const reviewBonus = 1.3;

export function topicOfDay(
  knowledge: Knowledge,
  offers: Offer[],
  tasksToday: (topic: string) => number,
  now: number,
) {
  const best = new Map<string, number>();
  for (const { taskId, repeat } of offers) {
    const topic = knowledge.profile.tasks.get(taskId)?.topic;
    if (topic === undefined) continue;
    const value = taskValue(knowledge, taskId, repeat, now);
    best.set(topic, Math.max(best.get(topic) ?? 0, value));
  }
  return maxBy([...knowledge.profile.topics.keys()], (topic) => {
    const busy = tasksToday(topic) >= busyDay ? busyShare : 1;
    const review =
      topicStatus(knowledge, topic, now).state === "review" ? reviewBonus : 1;
    return (best.get(topic) ?? 0) * busy * review;
  });
}

function reasonOf({ state, almost }: TopicStatus, fresh: boolean) {
  if (state === "notStarted") return fresh ? "first" : "next";
  if (state === "review") return "review";
  return almost ? "almost" : "started";
}

export function suggest(
  { knowledge, topics, tasks }: Learning,
  now: number,
): Suggestion | undefined {
  const offers = [
    ...freshTasks(knowledge).map((taskId) => ({ taskId, repeat: false })),
    ...[...tasks]
      .filter(([, task]) => isDue(task, now))
      .map(([taskId]) => ({ taskId, repeat: true })),
  ];
  const topic = topicOfDay(
    knowledge,
    offers,
    (name) => topics.get(name)?.tasksToday ?? 0,
    now,
  );
  const status = topic === undefined ? undefined : topics.get(topic)?.status;
  if (topic === undefined || !status) return;
  const fresh = [...topics.values()].every(
    (t) => t.status.state === "notStarted",
  );
  return { topic, reason: reasonOf(status, fresh) };
}
