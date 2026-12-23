"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, Suspense, use, useRef, useState } from "react";
import { PersonalBoundary } from "@/components/personal-boundary";
import {
  type TopicState,
  topicStates,
} from "@/features/progress/learning/status/topic-status";
import { Link } from "@/i18n/navigation";
import { queueEvent } from "@/lib/analytics-browser";
import type { HomeData } from "./personal";
import { TopicRow, type TopicRowProps } from "./topic-row";

type TopicLabel = Omit<TopicRowProps, "progress" | "unknown">;

interface TopicRowsProps {
  topics: TopicLabel[];
  progress: Promise<HomeData["rows"]>;
  filter?: TopicState;
}

const grid = "grid grid-cols-1 content-start xl:grid-cols-2 xl:gap-x-8";

function TopicRows({ topics, filter, ...props }: TopicRowsProps) {
  const progress = use(props.progress);

  return topics
    .filter(({ topic }) => !filter || progress[topic]?.state === filter)
    .map((label) => (
      <TopicRow key={label.topic} {...label} progress={progress[label.topic]} />
    ));
}

interface TopicMapLinkProps {
  className: string;
  children: ReactNode;
}

export function TopicMapLink({ className, children }: TopicMapLinkProps) {
  return (
    <Link
      href="#topic-map"
      prefetch={false}
      onClick={() => queueEvent("control_used", { control: "other_topic" })}
      className={className}
    >
      {children}
    </Link>
  );
}

export function TopicMap({ topics, progress }: Omit<TopicRowsProps, "filter">) {
  const t = useTranslations("Home");
  const [filter, setFilter] = useState<TopicState>();
  const [minHeight, setMinHeight] = useState(0);
  const list = useRef<HTMLUListElement>(null);

  return (
    <section id="topic-map" className="flex flex-col gap-3">
      <h2 className="font-semibold text-lg tracking-tight">{t("topicMap")}</h2>
      <PersonalBoundary
        fallback={
          <ul className={grid}>
            {topics.map((label) => (
              <TopicRow key={label.topic} {...label} unknown />
            ))}
          </ul>
        }
      >
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 scrollbar-none md:mx-0 md:flex-wrap md:px-0">
          {[undefined, ...topicStates].map((state) => (
            <button
              key={state ?? "all"}
              type="button"
              aria-pressed={filter === state}
              onClick={() => {
                setMinHeight((h) =>
                  Math.max(h, list.current?.offsetHeight ?? 0),
                );
                setFilter(state);
                queueEvent("control_used", {
                  control: "topic_map_filter",
                  value: state ?? "all",
                });
              }}
              className="h-9 shrink-0 rounded-full bg-muted px-4 font-medium text-muted-foreground text-sm aria-pressed:bg-data-tint aria-pressed:font-bold aria-pressed:text-data"
            >
              {state
                ? t(`state.${state}`)
                : t("allTopics", { count: topics.length })}
            </button>
          ))}
        </div>
        <ul ref={list} style={{ minHeight }} className={grid}>
          <Suspense
            fallback={topics.map((label) => (
              <TopicRow key={label.topic} {...label} />
            ))}
          >
            <TopicRows topics={topics} progress={progress} filter={filter} />
          </Suspense>
        </ul>
      </PersonalBoundary>
    </section>
  );
}
