"use client";

import { use, useEffect, useEffectEvent } from "react";
import type { SittingState } from "@/features/progress/learning/sitting-state";
import { useTaskSession } from "./task-session";

interface Sitting {
  state: SittingState;
  stuck: boolean;
}

export function SittingFeed({ sitting }: { sitting: Promise<Sitting> }) {
  const { restore, setStuck } = useTaskSession();
  const { state, stuck } = use(sitting);
  const apply = useEffectEvent((state: SittingState, stuck: boolean) => {
    restore(state);
    setStuck(stuck);
  });

  useEffect(() => apply(state, stuck), [state, stuck]);

  return null;
}
