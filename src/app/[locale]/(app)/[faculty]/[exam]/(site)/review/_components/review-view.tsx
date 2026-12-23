import { getTranslations } from "next-intl/server";
import { PageTitle } from "@/components/page-title";
import { buttonVariants } from "@/components/ui/button";
import { examOf } from "@/features/catalog/exams";
import { getTest } from "@/features/tests/finished-tests";
import { ExamBase, Link } from "@/i18n/navigation";
import { getSession } from "@/server/auth";
import { getProfileId } from "@/server/profile";
import { examAt } from "../../../_components/exam-at";
import { TestReview } from "./test-review";

export async function ReviewView({
  params,
}: {
  params: Promise<{ faculty: string; exam: string; code?: string }>;
}) {
  const t = await getTranslations("Review");
  const { code, ...exam } = await params;
  const found = await getTest(await getProfileId(), examAt(exam), code);
  const session = await getSession();

  return (
    <>
      <PageTitle className={found ? "sr-only" : "pt-4 pb-5"}>
        {t("title")}
      </PageTitle>
      {!found ? (
        <div className="flex max-w-xl flex-col items-start gap-4 rounded-3xl bg-card p-6 shadow-card md:px-7">
          <p className="text-subtle">{t("empty")}</p>
          <Link href="/variants" className={buttonVariants()}>
            {t("toVariants")}
          </Link>
        </div>
      ) : (
        <ExamBase path={examOf(found.test.examId).path}>
          <TestReview found={found} guest={!session} />
        </ExamBase>
      )}
    </>
  );
}
