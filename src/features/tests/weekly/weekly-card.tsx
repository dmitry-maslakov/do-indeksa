import { cn } from "cn";
import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { Await } from "@/components/await";
import { PersonalBoundary } from "@/components/personal-boundary";
import { segmentTone } from "@/components/segment-tone";
import { Skeleton } from "@/components/ui/skeleton";
import { TopicGlyph, TopicIcon } from "@/features/catalog/topic-icon";
import { topicLook } from "@/features/catalog/topics";
import type { WeeklyVariant } from "@/features/variants/weekly";
import { Link } from "@/i18n/navigation";
import { intentOf } from "@/lib/analytics-browser";
import type { Segment } from "@/lib/strip";
import { usePoints } from "@/lib/use-points";
import { reviewHref } from "../review";
import type { TestSummary } from "../summaries";
import { WeeklyWave } from "./weekly-wave";

const chipTone = (segment: Segment) =>
  segment === "done" ? "bg-card text-success-text" : segmentTone[segment].chip;

function ResultChips({ test }: { test: TestSummary }) {
  return test.tasks.map(({ number, segment, icon }) => (
    <span
      key={number}
      className={cn(
        "inline-flex size-9 items-center justify-center rounded-lg font-bold [&_svg]:size-3",
        chipTone(segment),
      )}
    >
      <TopicGlyph icon={icon} size="sm" />
    </span>
  ));
}

const actionSlot =
  "mt-1 h-13 w-full rounded-lg @4xl:col-start-3 @4xl:row-span-2 @4xl:row-start-1 @4xl:mt-0 @4xl:h-9";

interface CardProps extends WeeklyVariant {
  test?: TestSummary;
  loading?: boolean;
}

function Card({
  id,
  tasks,
  topics,
  hours,
  points,
  unit,
  daysLeft,
  test,
  loading,
}: CardProps) {
  const home = useTranslations("Home");
  const t = useTranslations("Variants");
  const score = usePoints();

  return (
    <div className="@container">
      <section className="group relative isolate flex flex-col items-start overflow-hidden rounded-xl bg-lime px-5 py-6 @4xl:grid @4xl:min-h-35 @4xl:content-center @4xl:grid-cols-[auto_1fr_auto] @4xl:items-center @4xl:gap-x-8 @4xl:gap-y-2 @4xl:px-8">
        <WeeklyWave className="-z-1 @4xl:w-1/3" />
        <h2 className="relative font-semibold text-xl tracking-tight @4xl:col-start-1 @4xl:self-end @4xl:row-start-1">
          {home("weekly")}
        </h2>
        <div className="relative mt-1 @4xl:col-start-1 @4xl:row-start-2 @4xl:mt-0 @4xl:self-start">
          {loading ? (
            <Skeleton className="h-14 w-28 rounded-lg bg-card/50" />
          ) : test ? (
            <>
              <p className="tabular-nums">
                <b className="font-bold text-4xl tracking-tight">
                  {score(test.score)}
                </b>
                <span className="font-semibold text-lime-text">
                  {" "}
                  / {test.max}
                </span>
              </p>
              <p className="text-lime-text text-xs">
                {t("weeklyNext", { days: daysLeft })}
              </p>
            </>
          ) : (
            <p className="text-xs">
              {home("weeklyMeta", {
                tasks,
                hours,
                points,
                unit,
                days: daysLeft,
              })}
            </p>
          )}
        </div>
        <div
          className={cn(
            "relative my-4 flex max-w-50 flex-wrap @4xl:col-start-2 @4xl:row-span-2 @4xl:row-start-1 @4xl:my-0 @4xl:max-w-108 @4xl:justify-self-center",
            test || loading ? "gap-1" : "gap-2",
          )}
        >
          {loading ? (
            topics.map(({ id }) => (
              <Skeleton key={id} className="size-9 rounded-lg bg-card/50" />
            ))
          ) : test ? (
            <ResultChips test={test} />
          ) : (
            topics.map(({ id, topic }) => (
              <TopicIcon key={id} {...topicLook(topic)} size="md" />
            ))
          )}
        </div>
        {loading ? (
          <Skeleton className={cn(actionSlot, "bg-card/50 @4xl:w-36")} />
        ) : (
          <Link
            href={test ? reviewHref(test.id) : `/variants/${id}`}
            data-intent={test ? undefined : intentOf({ via: "weekly" })}
            className={cn(
              actionSlot,
              "inline-flex items-center justify-center bg-card px-4 font-semibold text-sm transition-colors after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-ring group-hover:bg-lime-tint @4xl:w-auto",
            )}
          >
            {test ? t("weeklyReview") : home("startWeekly")}
          </Link>
        )}
      </section>
    </div>
  );
}

interface WeeklyCardProps extends WeeklyVariant {
  test: Promise<TestSummary | undefined>;
}

export function WeeklyCard({ test, ...weekly }: WeeklyCardProps) {
  return (
    <PersonalBoundary fallback={<Card {...weekly} />}>
      <Suspense fallback={<Card {...weekly} loading />}>
        <Await promise={test}>
          {(found) => <Card {...weekly} test={found} />}
        </Await>
      </Suspense>
    </PersonalBoundary>
  );
}
