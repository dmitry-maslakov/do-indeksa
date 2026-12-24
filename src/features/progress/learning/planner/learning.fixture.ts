import { dayMs } from "@/lib/dates";
import { slip } from "../knowledge/estimates";
import { initialKnowledge } from "../knowledge/knowledge";
import { examProfile, labelDeltas } from "../knowledge/profile";
import { fittingDifficulty, targetOf } from "../knowledge/task-value";
import type { Learning, TaskHistory } from "../state";
import type { Difficulty } from "../types";
import type { Candidate } from "./contracts";

export const start = Date.parse("2026-10-01T09:00:00Z");

export const candidate = (
  taskId: string,
  difficulty: Difficulty,
  type = "substitution",
): Candidate => ({ taskId, topic: "logarithms", type, difficulty });

export const history = (over: Partial<TaskHistory> = {}): TaskHistory => ({
  topic: "logarithms",
  difficulty: 2,
  lastResult: "wrong",
  dueAt: start,
  tries: 1,
  lastTryAt: start - dayMs,
  tz: null,
  ...over,
});

export const knowledgeFor = (pool: Candidate[], alpha = 0) => {
  const knowledge = initialKnowledge(
    examProfile({
      topics: ["logarithms"],
      tasks: pool.map((c) => ({
        id: c.taskId,
        topic: c.topic,
        type: c.type,
        difficulty: c.difficulty,
        options: 0,
        many: false,
        parts: 1,
      })),
      papers: [],
      dates: [],
    }),
  );
  knowledge.alpha.value = alpha;
  return knowledge;
};

export const alphaFor = (chance: number, level: Difficulty) => {
  const sure = chance / (1 - slip);
  return labelDeltas[level] + Math.log(sure / (1 - sure));
};

export const alphaAt = (level: Difficulty) =>
  alphaFor(targetOf(knowledgeFor([])), level);

export function learningAt(
  alpha: number,
  pool: Candidate[] = [],
  tasks: Record<string, TaskHistory> = {},
): Learning {
  const knowledge = knowledgeFor(pool, alpha);
  return {
    topics: new Map([
      [
        "logarithms",
        {
          status: { state: "inProgress", fill: 0, almost: false },
          tasksToday: 0,
          level: fittingDifficulty(knowledge, "logarithms", start),
        },
      ],
    ]),
    tasks: new Map(Object.entries(tasks)),
    knowledge,
  };
}
