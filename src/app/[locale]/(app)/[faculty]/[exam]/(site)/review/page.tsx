import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { LoadFailed } from "@/components/load-failed";
import { PageTitle } from "@/components/page-title";
import { PersonalBoundary } from "@/components/personal-boundary";
import { ReviewSkeleton } from "./_components/review-skeleton";
import { ReviewView } from "./_components/review-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Review");
  return { title: t("title") };
}

export default async function ReviewPage({
  params,
}: PageProps<"/[locale]/[faculty]/[exam]/review">) {
  const t = await getTranslations("Review");

  return (
    <main className="px-4 pb-10 md:px-10 md:pb-14">
      <PersonalBoundary
        fallback={
          <>
            <PageTitle className="pt-4 pb-5">{t("title")}</PageTitle>
            <LoadFailed />
          </>
        }
      >
        <Suspense fallback={<ReviewSkeleton />}>
          <ReviewView params={params} />
        </Suspense>
      </PersonalBoundary>
    </main>
  );
}
