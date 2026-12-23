import { attempt, mapKeys } from "es-toolkit";
import { useEffect, useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Visit } from "@/db/columns";
import { lastActiveAt } from "@/features/tests/state";
import { legacyExam } from "@/lib/legacy-addresses";

interface TestMeta {
  title: string;
  minutes: number;
  parts: number[];
}

export interface LocalTest extends Omit<TestMeta, "parts"> {
  testId: string;
  startedAt: number;
  updatedAt: number;
  current: number;
  answers: string[][];
  visits: Visit[];
}

const visit = (task: number, now: number): Visit => ({
  task,
  startedAt: now,
  endedAt: now,
});

const withPart = (parts: string[], index: number, value: string) =>
  Array.from({ length: Math.max(parts.length, index + 1) }, (_, i) =>
    i === index ? value : (parts[i] ?? ""),
  );

export const visitsAt = (test: LocalTest, now: number) =>
  test.visits.map((v, i) =>
    i === test.visits.length - 1 ? { ...v, endedAt: now } : v,
  );

export const testKey = (exam: string, variantId: string) =>
  `${exam}/${variantId}`;

function migrate(state: unknown, version: number) {
  if (version !== 4) return { tests: {} };
  const { tests } = state as Pick<TestState, "tests">;
  return { tests: mapKeys(tests, (_, id) => testKey(legacyExam, id)) };
}

const unsaved = { getItem: () => null, setItem() {}, removeItem() {} };

interface TestState {
  tests: Record<string, LocalTest>;
  start: (key: string, meta: TestMeta) => void;
  answer: (key: string, part: number, value: string) => void;
  fill: (key: string, tasks: number[], answers: string[]) => void;
  go: (key: string, index: number) => void;
  restore: (key: string, test: LocalTest) => void;
  hold: (key: string, test: LocalTest) => void;
  resume: (key: string) => void;
  seen: (key: string) => void;
  swap: (from: string, to: string) => void;
  renew: (key: string, testId: string) => void;
  clear: (key: string) => void;
}

export const useTestStore = create<TestState>()(
  persist(
    (set) => {
      const update = (key: string, change: (test: LocalTest) => LocalTest) =>
        set((s) => {
          const test = s.tests[key];
          return test ? { tests: { ...s.tests, [key]: change(test) } } : s;
        });

      return {
        tests: {},
        start: (key, { title, minutes, parts }) =>
          set((s) => {
            if (s.tests[key]) return s;
            const now = Date.now();
            const test: LocalTest = {
              testId: crypto.randomUUID(),
              title,
              minutes,
              startedAt: now,
              updatedAt: now,
              current: 0,
              answers: parts.map((count) =>
                Array.from({ length: count }, () => ""),
              ),
              visits: [visit(0, now)],
            };
            return { tests: { ...s.tests, [key]: test } };
          }),
        answer: (key, part, value) =>
          update(key, (test) => ({
            ...test,
            updatedAt: Date.now(),
            answers: test.answers.map((a, i) =>
              i === test.current ? withPart(a, part, value) : a,
            ),
          })),
        fill: (key, tasks, answers) =>
          update(key, (test) => ({
            ...test,
            updatedAt: Date.now(),
            answers: test.answers.map((a, i) =>
              tasks.includes(i) ? [...answers] : a,
            ),
          })),
        go: (key, index) =>
          update(key, (test) => {
            const now = Date.now();
            return {
              ...test,
              current: index,
              updatedAt: now,
              visits: [...visitsAt(test, now), visit(index, now)],
            };
          }),
        restore: (key, test) =>
          set((s) => {
            const local = s.tests[key];
            if (local && local.updatedAt >= test.updatedAt) return s;
            const now = Date.now();
            const resumed = {
              ...test,
              visits: [...test.visits, visit(test.current, now)],
            };
            return { tests: { ...s.tests, [key]: resumed } };
          }),
        hold: (key, test) =>
          set((s) => ({ tests: { ...s.tests, [key]: test } })),
        resume: (key) =>
          update(key, (test) => {
            const now = Date.now();
            const last = test.visits.at(-1);
            const visits = last
              ? test.visits.with(-1, { ...last, endedAt: lastActiveAt(test) })
              : test.visits;
            return {
              ...test,
              updatedAt: now,
              visits: [...visits, visit(test.current, now)],
            };
          }),
        seen: (key) =>
          update(key, (test) => ({
            ...test,
            visits: visitsAt(test, Date.now()),
          })),
        swap: (from, to) =>
          set((s) => {
            const { [from]: test, ...tests } = s.tests;
            if (!test) return s;
            const now = Date.now();
            const swapped = {
              ...test,
              testId: crypto.randomUUID(),
              updatedAt: now,
              answers: test.answers.with(test.current, []),
              visits: [
                ...test.visits.filter((v) => v.task !== test.current),
                visit(test.current, now),
              ],
            };
            return { tests: { ...tests, [to]: swapped } };
          }),
        renew: (key, testId) =>
          update(key, (test) =>
            test.testId === testId
              ? {
                  ...test,
                  testId: crypto.randomUUID(),
                  updatedAt: Date.now(),
                }
              : test,
          ),
        clear: (key) =>
          set((s) => {
            const { [key]: _, ...tests } = s.tests;
            return { tests };
          }),
      };
    },
    {
      name: "do-indeksa-exam",
      version: 5,
      migrate,
      storage: createJSONStorage(
        () => attempt(() => localStorage)[1] ?? unsaved,
      ),
      skipHydration: true,
    },
  ),
);

export function useTestHydrated() {
  useEffect(() => {
    if (!useTestStore.persist.hasHydrated()) useTestStore.persist.rehydrate();
  }, []);
  return useSyncExternalStore(
    (onChange) => useTestStore.persist.onFinishHydration(onChange),
    () => useTestStore.persist.hasHydrated(),
    () => false,
  );
}
