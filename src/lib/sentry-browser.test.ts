import { init } from "@sentry/nextjs";
import { afterEach, expect, it, vi } from "vitest";
import { startSentry } from "./sentry-browser";

vi.mock("@sentry/nextjs", () => ({
  init: vi.fn(),
  browserTracingIntegration: vi.fn(),
}));

const chrome =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("reports the user agent and no other header", async () => {
  vi.stubGlobal("navigator", { userAgent: chrome });
  await startSentry();
  expect(vi.mocked(init).mock.lastCall?.[0]).toMatchObject({
    dataCollection: {
      cookies: false,
      httpHeaders: { request: { allow: ["user-agent"] }, response: false },
    },
  });
});
