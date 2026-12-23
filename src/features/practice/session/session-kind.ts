import type { SessionKind } from "@/db/columns";
import { secondMs } from "@/lib/dates";

export const keepAliveMs = 30 * secondMs;

export const sessionLiveMs = 45 * secondMs;

export interface LastEvent {
  kind: SessionKind;
  recent: boolean;
  worked: boolean;
}

export function practiceKind(last?: LastEvent): Exclude<SessionKind, "mock"> {
  if (last?.recent && last.kind !== "mock") return last.kind;
  return last?.worked ? "retry" : "first";
}
