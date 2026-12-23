import { useInfiniteQuery } from "@tanstack/react-query";
import { withTimeout } from "es-toolkit";
import { useLocale } from "next-intl";
import { type BrowserEvents, queueEvent } from "./analytics-browser";
import { hourMs } from "./dates";
import { requestLimitMs } from "./request-limit";

export interface Page<T> {
  items: T[];
  next: number | null;
}

type List = BrowserEvents["list_page_loaded"]["list"];

interface FeedOptions {
  search?: string;
  exam?: string;
  keep?: boolean;
  offset?: number;
}

const keptMs = typeof window === "undefined" ? Infinity : hourMs;

export function useFeed<T extends { id: string }>(
  list: List,
  first: Page<T>,
  { search = "", exam, keep = false, offset = 0 }: FeedOptions,
) {
  const locale = useLocale();
  const path = `/api/${list}`;
  return useInfiniteQuery({
    queryKey: [
      path,
      locale,
      exam,
      search,
      offset,
      first.items.map((item) => item.id),
    ],
    queryFn: async ({ pageParam, signal }): Promise<Page<T>> => {
      const params = new URLSearchParams(search);
      params.set("offset", String(pageParam));
      params.set("locale", locale);
      if (exam) params.set("exam", exam);
      const page = await withTimeout(async (): Promise<Page<T>> => {
        const response = await fetch(`${path}?${params}`, { signal });
        if (!response.ok)
          throw new Error(`${path} failed: ${response.status}`, {
            cause: response.status,
          });
        return response.json();
      }, requestLimitMs);
      queueEvent("list_page_loaded", {
        list,
        offset: pageParam,
        items: page.items.length,
      });
      return page;
    },
    initialPageParam: offset,
    initialData: { pages: [first], pageParams: [offset] },
    initialDataUpdatedAt: 0,
    getNextPageParam: (last) => last.next,
    staleTime: "static",
    gcTime: keep ? keptMs : 0,
  });
}
