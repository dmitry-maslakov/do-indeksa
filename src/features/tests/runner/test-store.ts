import {
  attempt,
  isEqual,
  mapKeys,
  mapValues,
  omit,
  orderBy,
  union,
  uniqBy,
} from "es-toolkit";
import { useEffect, useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { TestDraft, Visit } from "@/db/test-draft";
import {
  answeredCount,
  arrange,
  isAnswered,
  isLeft,
  lastActiveAt,
  nextIndex,
} from "@/features/tests/state";
import type { UnfinishedTest } from "@/features/tests/test-sessions";
import { legacyExam } from "@/lib/legacy-addresses";

interface TestTasks {
  taskIds: string[];
  parts: number[];
}

export interface LocalTest {
  testId: string;
  taskIds: string[];
  startedAt: number;
  updatedAt: number;
  current: number;
  answers: string[][];
  visits: Visit[];
  revision: number;
  unsaved: boolean;
  edited: number[];
}

const unknownRevision = -1;

const visit = (task: number, now: number): Visit => ({
  task,
  startedAt: now,
  endedAt: now,
});

const withPart = (parts: string[], index: number, value: string) =>
  Array.from({ length: Math.max(parts.length, index + 1) }, (_, i) =>
    i === index ? value : (parts[i] ?? ""),
  );

const answeredTasks = (answers: string[][]) =>
  answers.flatMap((parts, i) => (isAnswered(parts) ? [i] : []));

const changed = (test: LocalTest): LocalTest => ({
  ...test,
  updatedAt: Math.max(Date.now(), test.updatedAt + 1),
  unsaved: true,
});

const answered = (
  test: LocalTest,
  tasks: number[],
  parts: string[],
): LocalTest => ({
  ...changed(test),
  answers: test.answers.map((own, i) => (tasks.includes(i) ? [...parts] : own)),
  edited: union(test.edited, tasks),
});

const underNewId = (test: LocalTest): LocalTest => ({
  ...changed(test),
  testId: crypto.randomUUID(),
  revision: 0,
  edited: answeredTasks(test.answers),
});

export function inOrder(test: LocalTest, taskIds: string[]): LocalTest {
  if (!taskIds.length || isEqual(test.taskIds, taskIds)) return test;
  if (!test.taskIds.length) return { ...test, taskIds };
  const place = (task: number) => taskIds.indexOf(test.taskIds[task] ?? "");
  return {
    ...test,
    ...arrange(test, test.taskIds, taskIds),
    taskIds,
    current: Math.max(0, place(test.current)),
    edited: test.edited.map(place).filter((task) => task >= 0),
  };
}

const isBasedOn = (test: LocalTest, base: LocalTest) =>
  test.testId === base.testId && test.revision === base.revision;

export const isTouched = (test: Pick<LocalTest, "startedAt" | "updatedAt">) =>
  test.updatedAt !== test.startedAt;

const stillEdited = (test: LocalTest, saved: TestDraft) =>
  test.edited.filter((i) => !isEqual(test.answers[i], saved.answers[i]));

const started = ({ taskIds, parts }: TestTasks, now: number): LocalTest => ({
  testId: crypto.randomUUID(),
  taskIds,
  startedAt: now,
  updatedAt: now,
  current: 0,
  answers: parts.map((count) => Array.from({ length: count }, () => "")),
  visits: [visit(0, now)],
  revision: 0,
  unsaved: false,
  edited: [],
});

const reopened = (test: LocalTest, now: number): LocalTest =>
  isLeft(test, now)
    ? test
    : { ...test, visits: [...test.visits, visit(test.current, now)] };

const fromServer = (
  taskIds: string[],
  { id, startedAt, updatedAt, revision, ...server }: UnfinishedTest,
): LocalTest => {
  const draft = arrange(server.draft, server.taskIds, taskIds);
  return {
    taskIds,
    testId: id,
    startedAt,
    updatedAt,
    current: nextIndex({ current: 0, answers: draft.answers }) ?? 0,
    ...draft,
    revision,
    unsaved: false,
    edited: [],
  };
};

function merged(test: LocalTest, server: UnfinishedTest): LocalTest {
  const saved = arrange(server.draft, server.taskIds, test.taskIds);
  const isOlder =
    test.revision === unknownRevision && test.updatedAt < server.updatedAt;
  const kept = test.edited.filter(
    (i) => !isOlder || !isAnswered(saved.answers[i] ?? []),
  );
  const answers = test.answers.map((own, i) =>
    kept.includes(i) ? own : (saved.answers[i] ?? own),
  );
  const edited = stillEdited({ ...test, edited: kept }, saved);
  const longestFirst = orderBy(
    [...test.visits, ...saved.visits],
    ["endedAt"],
    ["desc"],
  );
  const visits = orderBy(
    uniqBy(longestFirst, (v) => `${v.task} ${v.startedAt}`),
    ["startedAt"],
    ["asc"],
  );
  const next = {
    ...test,
    answers,
    visits,
    edited,
    updatedAt: Math.max(test.updatedAt, server.updatedAt),
    revision: server.revision,
    unsaved: edited.length > 0 || visits.length > saved.visits.length,
  };
  return visits.at(-1)?.task === test.current
    ? next
    : reopened(next, Date.now());
}

function newerOf(
  test: LocalTest | undefined,
  server: UnfinishedTest,
  taskIds: string[],
): LocalTest {
  if (test?.testId === server.id)
    return server.revision > test.revision ? merged(test, server) : test;
  if (test && (test.edited.length || test.updatedAt >= server.updatedAt))
    return test;
  return reopened(fromServer(taskIds, server), Date.now());
}

function opened(
  kept: LocalTest | undefined,
  tasks: TestTasks,
  server?: UnfinishedTest,
  isNew = true,
): LocalTest {
  const now = Date.now();
  const own = kept && inOrder(kept, tasks.taskIds);
  const test = server && isNew ? newerOf(own, server, tasks.taskIds) : own;
  if (!test || (isLeft(test, now) && answeredCount(test) === 0))
    return started(tasks, now);
  return isTouched(test) && test.testId !== server?.id
    ? { ...test, unsaved: true }
    : test;
}

export const visitsAt = (test: LocalTest, now: number) =>
  test.visits.map((v, i) =>
    i === test.visits.length - 1 ? { ...v, endedAt: now } : v,
  );

export const testKey = (exam: string, variantId: string) =>
  `${exam}/${variantId}`;

type Tests = Record<string, LocalTest>;

function migrate(state: unknown, version: number) {
  if (version !== 4 && version !== 5) return { tests: {} };
  const { tests } = state as { tests: Tests };
  const upgraded = mapValues(tests, (test) => ({
    ...test,
    taskIds: [],
    revision: unknownRevision,
    unsaved: isTouched(test),
    edited: answeredTasks(test.answers),
  }));
  return {
    tests:
      version === 4
        ? mapKeys(upgraded, (_, id) => testKey(legacyExam, id))
        : upgraded,
  };
}

const unsaved = { getItem: () => null, setItem() {}, removeItem() {} };

export const isSameEdit = (a: LocalTest | undefined, b: LocalTest) =>
  a?.testId === b.testId && a.updatedAt === b.updatedAt;

const newest = (stored: Tests, own: Tests) =>
  mapValues(stored, (test, key) => {
    const mine = own[key];
    if (!mine) return test;
    return mine.testId === test.testId && mine.updatedAt > test.updatedAt
      ? mine
      : inOrder(test, mine.taskIds);
  });

interface TestState {
  tests: Tests;
  open: (
    key: string,
    tasks: TestTasks,
    server?: UnfinishedTest,
    isNew?: boolean,
  ) => void;
  answer: (key: string, part: number, value: string) => void;
  fill: (key: string, tasks: number[], answers: string[]) => void;
  go: (key: string, index: number) => void;
  resume: (key: string) => void;
  seen: (key: string) => void;
  accept: (key: string, sent: LocalTest, revision: number) => void;
  merge: (key: string, base: LocalTest, server: UnfinishedTest) => void;
  swap: (from: string, to: string, taskIds: string[]) => void;
  renew: (key: string, testId: string) => void;
  clear: (key: string, test: LocalTest) => void;
}

export const useTestStore = create<TestState>()(
  persist(
    (set, _, api) => {
      const change = (edit: (tests: Tests) => Tests) => {
        api.persist.rehydrate();
        set(({ tests }) => ({ tests: edit(tests) }));
      };
      const update = (key: string, edit: (test: LocalTest) => LocalTest) =>
        change((tests) => {
          const test = tests[key];
          return test ? { ...tests, [key]: edit(test) } : tests;
        });

      return {
        tests: {},
        open: (key, ...input) =>
          change((tests) => ({
            ...tests,
            [key]: opened(tests[key], ...input),
          })),
        answer: (key, part, value) =>
          update(key, (test) => {
            const { current, answers } = test;
            const parts = withPart(answers[current] ?? [], part, value);
            return answered(test, [current], parts);
          }),
        fill: (key, tasks, answers) =>
          update(key, (test) => answered(test, tasks, answers)),
        go: (key, index) =>
          update(key, (test) => {
            const now = Date.now();
            return {
              ...changed(test),
              current: index,
              visits: [...visitsAt(test, now), visit(index, now)],
            };
          }),
        resume: (key) =>
          update(key, (test) => {
            const visits = visitsAt(test, lastActiveAt(test));
            return {
              ...changed(test),
              visits: [...visits, visit(test.current, Date.now())],
            };
          }),
        seen: (key) =>
          update(key, (test) => {
            const now = Date.now();
            return isLeft(test, now)
              ? test
              : { ...test, visits: visitsAt(test, now) };
          }),
        accept: (key, sent, revision) =>
          update(key, (test) =>
            isBasedOn(test, sent)
              ? {
                  ...test,
                  revision,
                  unsaved: !isSameEdit(test, sent),
                  edited: stillEdited(
                    test,
                    arrange(sent, sent.taskIds, test.taskIds),
                  ),
                }
              : test,
          ),
        merge: (key, base, server) =>
          update(key, (test) =>
            isBasedOn(test, base)
              ? merged({ ...test, visits: visitsAt(test, Date.now()) }, server)
              : test,
          ),
        swap: (from, to, taskIds) =>
          change(({ [from]: test, ...tests }) => {
            if (!test) return tests;
            const isNew = (id: string) => !test.taskIds.includes(id);
            const current = Math.max(0, taskIds.findIndex(isNew));
            const moved = underNewId(inOrder(test, taskIds));
            const visits = [...moved.visits, visit(current, Date.now())];
            return { ...tests, [to]: { ...moved, current, visits } };
          }),
        renew: (key, testId) =>
          update(key, (test) =>
            test.testId === testId ? underNewId(test) : test,
          ),
        clear: (key, test) =>
          change((tests) =>
            isSameEdit(tests[key], test) ? omit(tests, [key]) : tests,
          ),
      };
    },
    {
      name: "do-indeksa-exam",
      version: 6,
      migrate,
      merge: (stored, state) =>
        stored
          ? {
              ...state,
              tests: newest((stored as TestState).tests, state.tests),
            }
          : state,
      storage: createJSONStorage(
        () => attempt(() => localStorage)[1] ?? unsaved,
      ),
      skipHydration: true,
    },
  ),
);

export function useTestHydrated() {
  useEffect(() => {
    const { rehydrate, getOptions } = useTestStore.persist;
    const onStorage = ({ key }: StorageEvent) => {
      if (key === getOptions().name) rehydrate();
    };
    rehydrate();
    addEventListener("storage", onStorage);
    return () => removeEventListener("storage", onStorage);
  }, []);
  return useSyncExternalStore(
    (onChange) => useTestStore.persist.onFinishHydration(onChange),
    () => useTestStore.persist.hasHydrated(),
    () => false,
  );
}
