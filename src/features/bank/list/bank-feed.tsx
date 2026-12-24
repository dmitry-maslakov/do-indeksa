"use client";

import { cn } from "cn";
import { noop } from "es-toolkit";
import { useTranslations } from "next-intl";
import { type ReactNode, type Ref, useSyncExternalStore } from "react";
import { LoadMore } from "@/components/load-more";
import type { TaskStatuses } from "@/features/progress/status";
import { useExamPath } from "@/i18n/navigation";
import { intentOf } from "@/lib/analytics-browser";
import { type Page, useFeed } from "@/lib/use-feed";
import type { BankCard } from "../feed";
import { useBankFilters } from "../filters/use-bank-filters";
import {
  bankPageHref,
  loadBankFilters,
  pageAt,
  serializeBankFilters,
} from "../params";
import { useOpenedCard } from "./opened-card";
import { TaskCard } from "./task-card";

interface BankFeedProps {
  search: string;
  first: Page<BankCard>;
  offset: number;
  paged?: string;
  statuses?: Promise<TaskStatuses>;
}

interface ListProps {
  ref: Ref<HTMLDivElement>;
  busy: boolean;
  children: ReactNode;
}

function List({ ref, busy, children }: ListProps) {
  return (
    <div
      ref={ref}
      aria-busy={busy}
      className={cn(
        "flex flex-col gap-3 transition-opacity",
        busy && "opacity-50",
      )}
    >
      {children}
    </div>
  );
}

interface UrlListProps extends Omit<ListProps, "busy"> {
  search: string;
}

function UrlList({ search, ...props }: UrlListProps) {
  const [filters] = useBankFilters();
  return <List {...props} busy={serializeBankFilters(filters) !== search} />;
}

export function BankFeed({
  search,
  first,
  offset,
  paged,
  statuses,
}: BankFeedProps) {
  const t = useTranslations("Bank");
  const exam = useExamPath();
  const { q, status } = loadBankFilters(search);
  const feed = useFeed("bank", first, {
    search,
    exam,
    keep: !status,
    offset,
  });
  const next = feed.data.pages.at(-1)?.next;
  const hydrated = useSyncExternalStore(
    () => noop,
    () => true,
    () => false,
  );
  const list = useOpenedCard(hydrated && statuses !== undefined);
  const via = q ? "search" : "list";
  const cards = (
    <>
      {feed.data.pages
        .flatMap((page) => page.items)
        .map((card, i) => (
          <TaskCard
            key={card.id}
            card={card}
            statuses={statuses}
            intent={intentOf({ via, placement: "card", rank: offset + i + 1 })}
          />
        ))}
      <LoadMore
        key={feed.data.pages.length}
        feed={feed}
        href={paged && next ? bankPageHref(paged, pageAt(next)) : undefined}
      >
        {t("more")}
      </LoadMore>
    </>
  );

  return hydrated ? (
    <UrlList ref={list} search={search}>
      {cards}
    </UrlList>
  ) : (
    <List ref={list} busy={false}>
      {cards}
    </List>
  );
}
