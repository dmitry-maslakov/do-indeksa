import { round } from "es-toolkit";
import type { placements } from "@/features/practice/practice-events";
import { taskSignalNames } from "@/features/progress/learning/planner/contracts";

export const algoVersion = 5 as const;

export const pickReasons = [...taskSignalNames, "seen"] as const;

export type PickReason = (typeof pickReasons)[number];

export const recommendationOf = (
  surface: (typeof placements)[number],
  topic: string,
  pick?: {
    id: string;
    repeat?: boolean;
    reason?: PickReason;
    chance?: number;
  },
  slot = 1,
) =>
  pick?.reason
    ? {
        surface,
        task_id: pick.id,
        topic,
        algo_version: algoVersion,
        repeat: Boolean(pick.repeat),
        reason: pick.reason,
        chance: pick.chance === undefined ? undefined : round(pick.chance, 3),
        slot,
      }
    : undefined;
