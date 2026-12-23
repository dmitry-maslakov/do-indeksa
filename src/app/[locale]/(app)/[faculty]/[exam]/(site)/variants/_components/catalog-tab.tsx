import { getLocale } from "next-intl/server";
import { Suspense } from "react";
import { Await } from "@/components/await";
import { PersonalBoundary } from "@/components/personal-boundary";
import { pointsUnit, testPenalty } from "@/features/catalog/exams";
import {
  summarizeLatest,
  type TestSummary,
  testPage,
} from "@/features/tests/summaries";
import { variantsOf } from "@/features/variants/variants";
import { getProfileId } from "@/server/profile";
import { ExamRow } from "./exam-row";
import { TestHistory } from "./test-history";
import { TestsTable } from "./tests-table";

const kinds = ["official", "curated"] as const;

type Kind = (typeof kinds)[number];

export const kindsOf = (examId: string): readonly Kind[] =>
  kinds.filter((kind) => variantsOf(examId)[kind].length > 0);

const scoringOf = (examId: string) => ({
  penalized: testPenalty(examId) !== undefined,
  unit: pointsUnit(examId),
});

async function loadHistory(examId: string) {
  return testPage(await getProfileId(), examId, 0, await getLocale());
}

export async function loadLatest(examId: string, variantIds: string[]) {
  return summarizeLatest(
    await getProfileId(),
    examId,
    variantIds,
    await getLocale(),
  );
}

export async function CatalogTab({
  examId,
  searchParams,
}: Pick<PageProps<"/[locale]/[faculty]/[exam]/variants">, "searchParams"> & {
  examId: string;
}) {
  const { tab } = await searchParams;
  const [first, ...rest] = kindsOf(examId);
  const kind = rest.find((x) => x === tab) ?? first;

  if (tab === "history" || !kind) {
    const scoring = scoringOf(examId);
    return (
      <PersonalBoundary>
        <Suspense
          fallback={
            <TestsTable first="attempt" {...scoring}>
              {null}
            </TestsTable>
          }
        >
          <Await promise={loadHistory(examId)}>
            {(first) => <TestHistory first={first} {...scoring} />}
          </Await>
        </Suspense>
      </PersonalBoundary>
    );
  }

  return (
    <PersonalBoundary fallback={<VariantTable examId={examId} kind={kind} />}>
      <Suspense fallback={<VariantTable examId={examId} kind={kind} pending />}>
        <Await
          promise={loadLatest(
            examId,
            variantsOf(examId)[kind].map((v) => v.id),
          )}
        >
          {(tests) => (
            <VariantTable examId={examId} kind={kind} tests={tests} />
          )}
        </Await>
      </Suspense>
    </PersonalBoundary>
  );
}

export function VariantTable({
  examId,
  kind,
  tests,
  pending,
}: {
  examId: string;
  kind: Kind;
  tests?: TestSummary[];
  pending?: boolean;
}) {
  return (
    <TestsTable
      first={kind === "official" ? "year" : "test"}
      {...scoringOf(examId)}
    >
      {variantsOf(examId)[kind].map((v) => (
        <ExamRow
          key={v.id}
          title={v.title}
          href={`/variants/${v.id}`}
          original={v.original}
          solutions={`/variants/${v.id}/solutions`}
          test={tests?.find((r) => r.variantId === v.id)}
          unknown={!tests && !pending}
          pending={pending}
        />
      ))}
    </TestsTable>
  );
}
