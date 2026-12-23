"use client";

import { noop } from "es-toolkit";
import { useParams } from "next/navigation";
import { createContext, type ReactNode, use, useOptimistic } from "react";
import { useOpen } from "@/lib/use-open";

type Pair<T> = readonly [T, (value: T) => void];

const State = createContext<{
  topic: Pair<string | null>;
  sheet: Pair<boolean>;
}>({ topic: [null, noop], sheet: [false, noop] });

export function BankState({ children }: { children: ReactNode }) {
  const params = useParams<{ topic?: string }>();
  const topic = useOptimistic(params.topic ?? null);
  const sheet = useOpen();
  return <State value={{ topic, sheet }}>{children}</State>;
}

export const useBankState = () => use(State);
