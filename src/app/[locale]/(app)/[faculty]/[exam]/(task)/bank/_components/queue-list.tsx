"use client";

import { cn } from "cn";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { observe } from "react-intersection-observer";
import { arrange, shownUpcoming } from "@/features/bank/queue/arrange";
import type { Queue, QueueRow } from "@/features/bank/queue/queue";
import { recommendationOf } from "@/features/bank/queue/recommendation";
import { intentOf } from "@/lib/analytics-browser";
import { EarlierHeading } from "./earlier-heading";
import { JumpPill } from "./jump-pill";
import { QueueLink } from "./queue-link";
import type { RowState } from "./queue-mark";
import { useEarlier, useEarlierRows } from "./use-earlier";
import { useKeptPlace } from "./use-kept-place";
import { useQueueScroll } from "./use-queue-scroll";

interface QueueListProps {
  queue: Queue;
  current: string;
  topic: string;
  href: (id: string) => string;
}

const groupsPerLoad = 4;

interface EarlierView {
  task: string;
  depth: number;
  opened: ReadonlyMap<string, QueueRow[]>;
}

const sessionLine =
  "relative before:absolute before:inset-y-0 before:left-[15.25px] before:w-[1.5px] before:bg-input";

function revealAbove(list: HTMLElement, heading: HTMLElement) {
  const below =
    heading.getBoundingClientRect().bottom - list.getBoundingClientRect().top;
  if (Math.abs(below) < 1) list.scrollTop -= heading.offsetHeight;
}

const freshView = (task: string): EarlierView => ({
  task,
  depth: groupsPerLoad,
  opened: new Map(),
});

const stateOf = (
  place: "visit" | "upcoming",
  rank: number,
  here: boolean,
): RowState => {
  if (place === "visit") return here ? "current" : "past";
  return rank === 1 ? "next" : "later";
};

export function QueueList({ queue, current, topic, href }: QueueListProps) {
  const lists = arrange(queue, current);
  const upcoming = lists.upcoming.slice(0, shownUpcoming);
  const [live, setLive] = useState(false);
  const { list, events, release, back } = useQueueScroll(current, queue);
  const { here, keepAt } = useKeptPlace(list);
  const earlier = useEarlier(topic, queue.earlier);
  const loadRows = useEarlierRows(topic);
  const [view, setView] = useState(() => freshView(current));
  const top = useRef<HTMLDivElement>(null);
  const newest = useRef<HTMLHeadingElement>(null);

  if (view.task !== current) setView(freshView(current));

  const all = live ? (earlier.data?.groups ?? []) : [];
  const groups = all.slice(-view.depth);
  const more = groups.length < all.length;
  const shown = groups.length > 0;

  useEffect(() => setLive(true), []);

  useLayoutEffect(() => {
    const el = list.current;
    const heading = newest.current;
    if (!shown || !el || !heading) return;
    revealAbove(el, heading);
  }, [list, shown]);

  useEffect(() => {
    const root = list.current;
    const edge = top.current;
    if (!root || !edge || !more) return;
    return observe(
      edge,
      (inView) =>
        inView && setView((v) => ({ ...v, depth: v.depth + groupsPerLoad })),
      { root },
    );
  }, [list, more]);

  const toggleGroup = async (key: string, heading: HTMLElement) => {
    const loaded = view.opened.has(key)
      ? []
      : await loadRows(key).catch(() => []);
    if (!heading.isConnected) return;
    release();
    keepAt(heading);
    setView((v) => {
      if (v.task !== current) return v;
      const opened = new Map(v.opened);
      if (loaded.length) opened.set(key, loaded);
      else opened.delete(key);
      return { ...v, opened };
    });
  };

  const rows = [
    ...lists.visit.map((task, i) => ({
      task,
      place: "visit" as const,
      rank: i + 1,
    })),
    ...upcoming.map((task, i) => ({
      task,
      place: "upcoming" as const,
      rank: i + 1,
    })),
  ];

  const hereIndex = rows.findIndex(({ task }) => task.id === current);

  return (
    <div
      data-live={live || undefined}
      className="group/list relative flex min-h-0 flex-1 flex-col border-t"
    >
      <div
        ref={list}
        {...events}
        className={cn(
          "min-h-0 flex-1 overflow-y-auto px-2 pb-3 [overflow-anchor:none]",
          !queue.earlier && "pt-2",
        )}
      >
        <div>
          {more && <div ref={top} aria-hidden className="h-px" />}
          {earlier.data &&
            groups.map((group, index) => (
              <Fragment key={group.key}>
                <EarlierHeading
                  ref={index === groups.length - 1 ? newest : undefined}
                  period={group.period}
                  tz={earlier.data.tz}
                  now={earlier.dataUpdatedAt}
                  count={group.count}
                  open={view.opened.has(group.key)}
                  onToggle={(heading) => toggleGroup(group.key, heading)}
                />
                {view.opened.get(group.key)?.map((task, i) => (
                  <QueueLink
                    key={task.id}
                    task={task}
                    href={href(task.id)}
                    intent={intentOf({
                      via: "picker",
                      placement: "rail_earlier",
                      rank: i + 1,
                    })}
                    state="past"
                    ahead={false}
                    entering={false}
                    page={current}
                    earlier
                  />
                ))}
              </Fragment>
            ))}
          {queue.earlier && (
            <div ref={here} className={cn("h-2", shown && sessionLine)} />
          )}
          {rows.map(({ task, place, rank }, index) => (
            <QueueLink
              key={task.id}
              task={task}
              href={href(task.id)}
              intent={intentOf({
                via: "picker",
                placement: `rail_${place}`,
                rank,
              })}
              state={stateOf(place, rank, task.id === current)}
              ahead={index > hereIndex}
              entering={live}
              page={current}
              recommendation={
                place === "upcoming"
                  ? recommendationOf("rail_upcoming", topic, task, rank)
                  : undefined
              }
            />
          ))}
        </div>
      </div>
      <JumpPill
        list={list}
        current={current}
        onJump={() => {
          setView(freshView(current));
          back();
        }}
      />
    </div>
  );
}
