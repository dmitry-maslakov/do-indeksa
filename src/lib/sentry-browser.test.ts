import { captureException, init } from "@sentry/nextjs";
import { afterEach, expect, it, vi } from "vitest";
import { keepEarlyError, reportError, startSentry } from "./sentry-browser";

vi.mock("@sentry/nextjs", () => ({
  init: vi.fn(),
  browserTracingIntegration: vi.fn(),
  captureException: vi.fn(),
  captureRouterTransitionStart: vi.fn(),
}));

const chrome =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const crawler =
  "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

async function traceRate({
  cookie = "",
  userAgent = chrome,
  globalPrivacyControl = false,
}) {
  vi.stubGlobal("document", { cookie });
  vi.stubGlobal("navigator", { userAgent, globalPrivacyControl });
  await startSentry();
  const options = vi.mocked(init).mock.lastCall?.[0];
  return () => options?.tracesSampler?.({} as never);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it("reports errors from before and after the start", async () => {
  vi.stubGlobal("navigator", { userAgent: chrome });
  const [thrown, caught, late] = [new Error(), new Error(), new Error()];
  keepEarlyError(thrown);
  reportError(caught);
  await startSentry();
  reportError(late);
  expect(vi.mocked(captureException).mock.calls).toEqual([
    [thrown],
    [caught],
    [late],
  ]);
});

it.each([
  ["a visitor who made no choice", {}, 1],
  ["a visitor who opted out", { cookie: "analytics=off" }, 0],
  ["Global Privacy Control", { globalPrivacyControl: true }, 0],
  ["a crawler", { userAgent: crawler }, 0],
])("samples the traces of %s at the right rate", async (_, visitor, rate) => {
  expect((await traceRate(visitor))()).toBe(rate);
});

it("follows a change of the choice without a reload", async () => {
  const rate = await traceRate({});
  vi.stubGlobal("document", { cookie: "analytics=off" });
  expect(rate()).toBe(0);
  vi.stubGlobal("document", { cookie: "" });
  expect(rate()).toBe(1);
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
