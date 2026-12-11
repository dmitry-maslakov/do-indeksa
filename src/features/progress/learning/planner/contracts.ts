import type { LearningPolicy, TaskSignalName } from "../policy";
import type { Learning } from "../state";
import type { Difficulty } from "../types";

export interface Candidate {
  taskId: string;
  topic: string;
  type: string;
  difficulty: Difficulty;
}

export interface PlanContext {
  learning: Learning;
  candidates: Candidate[];
  picked: Candidate[];
  policy: LearningPolicy;
  now: number;
}

export interface Signal {
  name: TaskSignalName;
  score: (candidate: Candidate, context: PlanContext) => number;
}

export interface Rule {
  allows: (candidate: Candidate, context: PlanContext) => boolean;
}

export interface Decision {
  candidate: Candidate;
  reason: TaskSignalName;
}
