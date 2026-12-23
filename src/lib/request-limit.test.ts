import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { minuteMs } from "./dates";
import { limitActions, requestLimitMs, resendPauseMs } from "./request-limit";

const send = vi.fn<typeof fetch>();
const action = { method: "POST", headers: { "next-action": "id" } };

const answerAfter = (ms: number) =>
  send.mockImplementation(
    (_, init) =>
      new Promise((resolve, reject) => {
        setTimeout(() => resolve(new Response("late")), ms);
        init?.signal?.addEventListener("abort", () =>
          reject(init.signal?.reason),
        );
      }),
  );

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", { fetch: send });
  limitActions();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  send.mockReset();
});

it("ends an action without an answer as an abort", async () => {
  answerAfter(minuteMs);
  const failed = expect(window.fetch("/", action)).rejects.toMatchObject({
    name: "AbortError",
  });
  await vi.advanceTimersByTimeAsync(requestLimitMs - 1);
  expect(send.mock.lastCall?.[1]?.signal?.aborted).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  await failed;
});

it("reports a lost connection after a pause, so a resend loop stays slow", async () => {
  send.mockRejectedValue(new TypeError("Failed to fetch"));
  const settled = vi.fn();
  window.fetch("/", action).catch(settled);
  await vi.advanceTimersByTimeAsync(resendPauseMs - 1);
  expect(settled).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(settled).toHaveBeenCalledWith(new TypeError("Failed to fetch"));
});

it("does not limit the body of an answer", async () => {
  answerAfter(requestLimitMs - 1);
  const answered = window.fetch("/", action);
  await vi.advanceTimersByTimeAsync(minuteMs);
  await answered;
  expect(send.mock.lastCall?.[1]?.signal?.aborted).toBe(false);
});

it.each([
  ["another request", { headers: { rsc: "1" } }],
  [
    "an action with its own signal",
    { ...action, signal: new AbortController().signal },
  ],
])("does not change %s", async (_, init) => {
  answerAfter(0);
  const answered = window.fetch("/", init);
  await vi.runAllTimersAsync();
  await answered;
  expect(send.mock.lastCall?.[1]).toBe(init);
});
