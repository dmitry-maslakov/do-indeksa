import { maxBy } from "es-toolkit";
import type { SuggestionReason } from "@/db/columns";
import type { Knowledge } from "./learning/knowledge/knowledge";
import { freshTasks, taskValue } from "./learning/knowledge/task-value";
import { isDue } from "./learning/repeats/history";
import { visitGapMs } from "./learning/rhythm";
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

const stuckAfter = 3;

const leaveAfter = 5;

export const isStuck = ({ failStreak }: Knowledge) => failStreak >= stuckAfter;

const spentShare = 0.25;

export function topicScores(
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
  return new Map(
    [...knowledge.profile.topics.keys()].map((topic) => {
      const busy = tasksToday(topic) >= busyDay ? busyShare : 1;
      const review =
        topicStatus(knowledge, topic, now).state === "review" ? reviewBonus : 1;
      return [topic, (best.get(topic) ?? 0) * busy * review];
    }),
  );
}

const bestOf = (scores: Map<string, number>, skip?: string) =>
  maxBy(
    [...scores].filter(([topic]) => topic !== skip),
    ([, score]) => score,
  )?.[0];

function ongoing({ topics }: Knowledge, now: number) {
  const last = maxBy([...topics], ([, topic]) => topic.practicedAt);
  return last && now - last[1].practicedAt < visitGapMs ? last[0] : undefined;
}

function nextTopic(
  knowledge: Knowledge,
  scores: Map<string, number>,
  now: number,
): { topic?: string; left?: boolean } {
  const current = ongoing(knowledge, now);
  const best = bestOf(scores);
  if (current === undefined || best === undefined) return { topic: best };
  if (knowledge.run.topic === current && knowledge.run.fails >= leaveAfter)
    return { topic: bestOf(scores, current) ?? best, left: true };
  const kept = scores.get(current) ?? 0;
  const keep = kept > 0 && kept >= spentShare * (scores.get(best) ?? 0);
  return { topic: keep ? current : best };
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
  const fresh = [...topics.values()].every(
    (t) => t.status.state === "notStarted",
  );
  const [first] = knowledge.profile.topics.keys();
  const { topic, left } = fresh
    ? { topic: first }
    : nextTopic(
        knowledge,
        topicScores(
          knowledge,
          offers,
          (name) => topics.get(name)?.tasksToday ?? 0,
          now,
        ),
        now,
      );
  const status = topic === undefined ? undefined : topics.get(topic)?.status;
  if (topic === undefined || !status) return;
  return { topic, reason: left ? "change" : reasonOf(status, fresh) };
}
