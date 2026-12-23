import "server-only";
import type { Locale } from "next-intl";
import { examOf } from "@/features/catalog/exams";
import type { TopicIconData } from "@/features/catalog/topic-look";
import { topicLook } from "@/features/catalog/topics";
import { variantTitle } from "@/features/variants/variant-title";
import {
  type ExamVariant,
  getVariant,
  slotsOf,
} from "@/features/variants/variants";
import { type WeeklyVariant, weeklyVariant } from "@/features/variants/weekly";
import type { Segment } from "@/lib/strip";
import type { Page } from "@/lib/use-feed";
import { getLatestTests, getTestAttempts, getTests } from "./finished-tests";
import { review } from "./review";

type TestRow = Awaited<ReturnType<typeof getTests>>[number];

type TestKind = ExamVariant["kind"] | "weekly";

export interface TestSummary {
  id: string;
  variantId: string;
  kind: TestKind;
  title: string;
  finishedAt: number;
  examTasks: number;
  tasks: { number: number; segment: Segment; icon: TopicIconData }[];
  penalized: boolean;
  score: number;
  max: number;
  spentMs: number;
}

export async function summarizeTests(
  profileId: string,
  tests: TestRow[],
  locale: Locale,
): Promise<TestSummary[]> {
  const attempts = await getTestAttempts(
    profileId,
    tests.map((test) => test.id),
  );
  const byTest = Map.groupBy(attempts, (a) => a.testId);
  return Promise.all(
    tests.map(async (test) => {
      const { examId } = test;
      const variant = getVariant(examId, test.variantId);
      const result = review(
        slotsOf(examId, test.taskIds),
        byTest.get(test.id) ?? [],
      );
      const weekly =
        weeklyVariant(examId, test.finishedAt)?.id === test.variantId;
      return {
        id: test.id,
        variantId: test.variantId,
        kind: weekly ? "weekly" : (variant?.kind ?? "custom"),
        title: variant ? await variantTitle(variant, locale) : test.variantId,
        finishedAt: test.finishedAt.getTime(),
        examTasks: examOf(examId).positions.length,
        tasks: result.rows.map(({ number, segment, topic }) => ({
          number,
          segment,
          icon: topicLook(topic).icon,
        })),
        penalized: result.rows.some((r) => r.costs),
        score: result.score,
        max: result.max,
        spentMs: result.spentMs,
      };
    }),
  );
}

const pageSize = 20;

export async function testPage(
  profileId: string,
  examId: string,
  offset: number,
  locale: Locale,
): Promise<Page<TestSummary>> {
  const rows = await getTests(profileId, examId, pageSize + 1, offset);
  return {
    items: await summarizeTests(profileId, rows.slice(0, pageSize), locale),
    next: rows.length > pageSize ? offset + pageSize : null,
  };
}

export async function summarizeLatest(
  profileId: string,
  examId: string,
  variantIds: string[],
  locale: Locale,
) {
  return summarizeTests(
    profileId,
    await getLatestTests(profileId, examId, variantIds),
    locale,
  );
}

export async function summarizeWeekly(
  profileId: string,
  examId: string,
  weekly: WeeklyVariant,
  locale: Locale,
) {
  const tests = await summarizeLatest(profileId, examId, [weekly.id], locale);
  return tests.find(
    (test) =>
      weeklyVariant(examId, new Date(test.finishedAt))?.week === weekly.week,
  );
}
