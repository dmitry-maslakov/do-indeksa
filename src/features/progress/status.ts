import type { SessionKind } from "@/db/columns";

export const taskStatuses = ["new", "solved", "wrong"] as const;

export type TaskStatus = (typeof taskStatuses)[number];

export type Answered = Exclude<TaskStatus, "new">;

export type Result = Answered | "revealed";

export type TouchStatus = Result | "skipped" | "opened";

export type TaskStatuses = Map<string, Answered>;

export interface Touch {
  taskId: string;
  from: number;
  to: number;
  kind: SessionKind;
}

export interface Outcome {
  taskId: string;
  at: number;
  result: Result;
}
