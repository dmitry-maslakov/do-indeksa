import { getLocale, getTranslations } from "next-intl/server";
import { SignInStrip } from "@/features/account/sign-in-strip";
import { examOf, pointsUnit, testForm } from "@/features/catalog/exams";
import { figureOf, taskHref } from "@/features/catalog/tasks";
import { answersOf, formsOf } from "@/features/tests/comparisons";
import type { getTest } from "@/features/tests/finished-tests";
import { review } from "@/features/tests/review";
import { rulesOf } from "@/features/tests/test-rules";
import { findSetCode } from "@/features/variants/custom/sets";
import { variantTitle } from "@/features/variants/variant-title";
import { getVariant, tasksFor } from "@/features/variants/variants";
import { toMinutes } from "@/lib/dates";
import type { ReviewEntry } from "./review-entry";
import { ReviewSummary } from "./review-summary";
import { ReviewTasks } from "./review-tasks";

export async function TestReview({
  found,
  guest,
}: {
  found: NonNullable<Awaited<ReturnType<typeof getTest>>>;
  guest: boolean;
}) {
  const { examId } = found.test;
  const locale = await getLocale();
  const strip = await getTranslations("SignInStrip");
  const variant = getVariant(examId, found.test.variantId);
  const rules = rulesOf(found.test);
  const formOf = formsOf(testForm(examId), found.attempts);
  const [tasks, code] = await Promise.all([
    tasksFor(examId, found.test.taskIds, locale, { formOf, rules }),
    variant?.kind === "custom" && findSetCode(variant.taskIds),
  ]);
  const { about, facultyShort } = examOf(examId);
  const byMethod = about?.grading === "method";
  const result = review(tasks, found.attempts);
  const answers = answersOf(formOf, found.test.taskIds, found.attempts);
  const entries: ReviewEntry[] = result.rows.map(
    ({ attempt, costs, ...task }) => {
      const ms = attempt?.durationMs ?? 0;
      return {
        ...task,
        href: taskHref(examId, task.taskId),
        statement: task.statement + figureOf(task.taskId),
        penalized: costs !== undefined,
        ms,
        minutesSpent: toMinutes(ms),
        answers: answers[task.taskId] ?? [],
        outcomes: attempt?.outcomes ?? [],
      };
    },
  );

  return (
    <div className="flex flex-col gap-6 pt-2 md:gap-8 md:pt-5">
      <ReviewSummary
        review={result}
        penalty={rules.penalty}
        unit={pointsUnit(examId)}
        variantId={found.test.variantId}
        href={code ? `/v/${code}` : `/variants/${found.test.variantId}`}
        title={
          variant ? await variantTitle(variant, locale) : found.test.variantId
        }
        faculty={byMethod ? facultyShort : "none"}
        original={variant?.kind === "custom" ? undefined : variant?.original}
        finishedAt={found.test.finishedAt}
      >
        {guest && <SignInStrip from="result">{strip("result")}</SignInStrip>}
      </ReviewSummary>
      <ReviewTasks
        tasks={entries}
        timed={result.timed}
        testSessionId={found.test.id}
      />
    </div>
  );
}
