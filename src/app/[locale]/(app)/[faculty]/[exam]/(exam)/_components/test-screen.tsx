import { getLocale } from "next-intl/server";
import { SavedTest } from "@/features/tests/runner/saved-test";
import { getUnfinishedTest } from "@/features/tests/test-sessions";
import type { ComposeMode } from "@/features/variants/custom/compose";
import { swapIds } from "@/features/variants/custom/compose-set";
import { variantTitle } from "@/features/variants/variant-title";
import {
  type ExamVariant,
  minutesOf,
  tasksFor,
} from "@/features/variants/variants";
import { getProfileId } from "@/server/profile";

export async function TestScreen({
  examId,
  variant,
  code,
  fallback,
}: {
  examId: string;
  variant: ExamVariant;
  code?: string;
  fallback?: ComposeMode;
}) {
  const locale = await getLocale();
  const tasks = await tasksFor(examId, variant.taskIds, locale);
  const minutes = minutesOf(examId, variant);
  const title = await variantTitle(variant, locale);

  return (
    <main className="px-4 pb-28 max-2xs:pb-36 md:px-10 md:pt-2 md:pb-15">
      <h1 className="sr-only">{title}</h1>
      <SavedTest
        key={variant.id}
        variantId={variant.id}
        kind={variant.kind}
        tasks={tasks}
        minutes={minutes}
        title={title}
        code={code}
        saved={getProfileId().then((id) =>
          getUnfinishedTest(id, examId, variant.id),
        )}
        fallback={fallback}
        swaps={
          variant.kind === "custom"
            ? swapIds(examId, variant.taskIds)
            : undefined
        }
      />
    </main>
  );
}
