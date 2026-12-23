"use client";

import { useTranslations } from "next-intl";
import { EmptyNote } from "@/components/empty-note";
import { LoadMore } from "@/components/load-more";
import type { TestSummary } from "@/features/tests/summaries";
import { useExamPath } from "@/i18n/navigation";
import { type Page, useFeed } from "@/lib/use-feed";
import { ExamRow } from "./exam-row";
import { TestsTable, type TestsTableProps } from "./tests-table";

interface TestHistoryProps extends Pick<TestsTableProps, "penalized" | "unit"> {
  first: Page<TestSummary>;
}

export function TestHistory({ first, ...scoring }: TestHistoryProps) {
  const t = useTranslations("Variants");
  const home = useTranslations("Home");

  if (first.items.length === 0) {
    return (
      <EmptyNote
        text={t("historyEmpty")}
        href="/variants"
        action={home("startTest")}
      />
    );
  }

  return (
    <TestFeed
      key={first.items.map((test) => test.id).join()}
      first={first}
      {...scoring}
    />
  );
}

function HistoryRow({ test }: { test: TestSummary }) {
  const t = useTranslations("Variants");

  return (
    <ExamRow
      title={t("testTitle", { kind: test.kind, title: test.title })}
      kind={t("testKind", { kind: test.kind, count: test.segments.length })}
      href={`/variants/${test.variantId}`}
      test={test}
    />
  );
}

function TestFeed({ first, ...scoring }: TestHistoryProps) {
  const t = useTranslations("Bank");
  const exam = useExamPath();
  const feed = useFeed("tests", first, { exam });

  return (
    <>
      <TestsTable first="attempt" {...scoring}>
        {feed.data.pages
          .flatMap((page) => page.items)
          .map((test) => (
            <HistoryRow key={test.id} test={test} />
          ))}
      </TestsTable>
      <LoadMore key={feed.data.pages.length} feed={feed}>
        {t("more")}
      </LoadMore>
    </>
  );
}
