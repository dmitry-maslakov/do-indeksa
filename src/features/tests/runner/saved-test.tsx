"use client";

import { Suspense, use, useState } from "react";
import { LoadFailed } from "@/components/load-failed";
import { PersonalBoundary } from "@/components/personal-boundary";
import type { UnfinishedTest } from "@/features/tests/test-sessions";
import { useExamPath } from "@/i18n/navigation";
import { TestTitle } from "./test-bar";
import { TestGhost } from "./test-ghost";
import { TestRunner, type TestRunnerProps } from "./test-runner";
import {
  isTouched,
  testKey,
  useTestHydrated,
  useTestStore,
} from "./test-store";

type RunnerProps = Omit<TestRunnerProps, "saved">;

interface SavedTestProps extends RunnerProps {
  saved: Promise<UnfinishedTest | undefined>;
}

function LoadedTest({ saved, ...runner }: SavedTestProps) {
  return <TestRunner {...runner} saved={use(saved)} />;
}

function KeptTest(runner: RunnerProps) {
  const key = testKey(useExamPath(), runner.variantId);
  const [kept] = useState(() => {
    const test = useTestStore.getState().tests[key];
    return test !== undefined && isTouched(test);
  });
  if (kept) return <TestRunner {...runner} />;
  return (
    <>
      <div className="-mx-2 flex min-h-14 items-center gap-2 py-1 md:hidden">
        <TestTitle title={runner.title} />
      </div>
      <LoadFailed />
    </>
  );
}

function LocalTest(runner: RunnerProps) {
  return useTestHydrated() ? <KeptTest {...runner} /> : <TestGhost />;
}

export function SavedTest({ saved, ...runner }: SavedTestProps) {
  return (
    <PersonalBoundary fallback={<LocalTest {...runner} />}>
      <Suspense fallback={<TestGhost />}>
        <LoadedTest {...runner} saved={saved} />
      </Suspense>
    </PersonalBoundary>
  );
}
