"use client";

import { cn } from "cn";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { chipOf } from "@/components/segment-tone";
import { controlOf } from "@/lib/analytics-browser";
import { focusInView } from "@/lib/focus-in-view";
import { usePoints } from "@/lib/use-points";
import type { ReviewEntry } from "./review-entry";
import { ReviewTask, TaskBadge } from "./review-task";

interface ReviewTasksProps {
  tasks: ReviewEntry[];
  timed: boolean;
  testSessionId: string;
}

const firstToReview = (tasks: ReviewEntry[]) =>
  Math.max(
    0,
    tasks.findIndex((task) => task.segment !== "done"),
  );

const shades = [
  "bg-foreground/5",
  "bg-foreground/10",
  "bg-foreground/15",
  "bg-foreground/25",
];

const toneOf = (ms: number, longest: number) =>
  ms === 0 || longest === 0
    ? "text-subtle"
    : shades[
        Math.min(shades.length - 1, Math.floor((ms / longest) * shades.length))
      ];

export function ReviewTasks({ tasks, timed, testSessionId }: ReviewTasksProps) {
  const t = useTranslations("Review");
  const points = usePoints();
  const [index, setIndex] = useState(() => firstToReview(tasks));
  const heading = useRef<HTMLHeadingElement>(null);
  const step = (to: number) => {
    flushSync(() => setIndex(to));
    focusInView(heading.current);
  };
  const task = tasks[index];
  const longest = Math.max(0, ...tasks.map((x) => x.ms));
  if (!task) return null;

  const choose = (i: number, x: ReviewEntry) => ({
    "aria-current": i === index || undefined,
    "data-control":
      i === index
        ? undefined
        : controlOf({ control: "review_row", value: String(x.number) }),
    onClick: () => setIndex(i),
  });

  const penalized = tasks.some((x) => x.penalized);

  const score = (x: ReviewEntry) => {
    if (x.penalized && x.segment !== "done") return points(x.earned);
    return x.segment === "none" ? "—" : `${points(x.earned)}/${x.points}`;
  };

  return (
    <section
      aria-label={t("tasks")}
      className="grid gap-4 lg:grid-cols-[21rem_minmax(0,1fr)] xl:grid-cols-[26.25rem_minmax(0,1fr)] lg:items-stretch lg:gap-6"
    >
      <ol className="hidden flex-col gap-0.5 rounded-[20px] bg-muted p-2 lg:flex">
        {tasks.map((x, i) => (
          <li key={x.taskId}>
            <button
              type="button"
              {...choose(i, x)}
              className={cn(
                "grid w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-sm outline-none hover:bg-untouched focus-visible:ring-2 focus-visible:ring-ring aria-[current]:bg-card aria-[current]:shadow-raised",
                penalized ? "min-h-8.5 py-1" : "min-h-10.5 py-2",
                timed
                  ? "grid-cols-[1.5rem_minmax(0,1fr)_auto_2.5rem]"
                  : "grid-cols-[1.5rem_minmax(0,1fr)_2.5rem]",
              )}
            >
              <TaskBadge entry={x} />
              <span className="line-clamp-2 font-medium leading-snug in-aria-[current]:font-semibold">
                {x.topicName}
                <span
                  className={
                    x.penalized && x.earned <= 0 && x.segment !== "error"
                      ? "whitespace-nowrap font-normal text-subtle"
                      : "sr-only"
                  }
                >
                  {" · "}
                  {t("status", { segment: x.segment })}
                </span>
              </span>
              {timed && (
                <span
                  className={cn(
                    "rounded-md px-1.5 text-xs tabular-nums",
                    toneOf(x.ms, longest),
                  )}
                >
                  {x.ms > 0 ? t("minutes", { minutes: x.minutesSpent }) : "—"}
                </span>
              )}
              <span
                className={cn(
                  "text-right font-semibold tabular-nums",
                  x.earned < 0 && "text-error-text",
                )}
              >
                {score(x)}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <ol
        className={cn(
          "grid gap-1 lg:hidden",
          penalized ? "grid-cols-5" : "auto-cols-fr grid-flow-col",
        )}
      >
        {tasks.map((x, i) => (
          <li key={x.taskId}>
            <button
              type="button"
              {...choose(i, x)}
              aria-label={`${t("task", { number: x.number })} · ${t("status", { segment: x.segment })}`}
              className={cn(
                "flex h-10.5 w-full flex-col items-center justify-center rounded-[10px] outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[current]:outline-2 aria-[current]:outline-foreground aria-[current]:outline-offset-2 aria-[current]:outline-solid",
                chipOf(x.segment, x.penalized),
              )}
            >
              <span className="font-bold text-sm leading-4.5 tabular-nums">
                {x.number}
              </span>
              <span className="text-[10px] leading-3 tabular-nums">
                {x.penalized ? points(x.earned) : score(x)}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <ReviewTask
        key={task.taskId}
        entry={task}
        timed={timed}
        testSessionId={testSessionId}
        prev={tasks[index - 1]?.number}
        next={tasks[index + 1]?.number}
        total={tasks.length}
        position={index + 1}
        heading={heading}
        onPrev={() => step(index - 1)}
        onNext={() => step(index + 1)}
      />
    </section>
  );
}
