import { sumBy } from "es-toolkit";

export interface TaskStat {
  taskId: string;
  topic: string;
  attempts: number;
  right: number;
}

const minSample = 3;

const weakCount = 3;

export function weakTopics(stats: TaskStat[], topics: string[]) {
  return topics
    .flatMap((topic) => {
      const mine = stats.filter((s) => s.topic === topic);
      const total = sumBy(mine, (s) => s.attempts);
      if (total < minSample) return [];
      const pct = Math.round((sumBy(mine, (s) => s.right) / total) * 100);
      return [{ topic, pct }];
    })
    .sort((a, b) => a.pct - b.pct)
    .slice(0, weakCount)
    .map((w) => w.topic);
}
