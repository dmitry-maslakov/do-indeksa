import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useFeed } from "./use-feed";

function Feed() {
  const { data } = useFeed(
    "bank",
    { items: [{ id: "log-001" }], next: null },
    { exam: "/ftn/p1", keep: true },
  );
  return data.pages[0]?.items[0]?.id;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

it("leaves no timer behind a kept list on the server", () => {
  const html = renderToString(
    <NextIntlClientProvider locale="sr-Latn">
      <QueryClientProvider client={new QueryClient()}>
        <Feed />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
  expect(html).toBe("log-001");
  expect(vi.getTimerCount()).toBe(0);
});
