import { afterEach, expect, it, vi } from "vitest";
import { getJson } from "./get-json";
import { requestLimitMs } from "./request-limit";

const { signal } = new AbortController();
const send = vi.fn<typeof fetch>();
vi.stubGlobal("fetch", send);

afterEach(() => {
  vi.useRealTimers();
});

it("returns the parsed body", async () => {
  send.mockResolvedValue(Response.json({ next: 10 }));
  expect(await getJson("/api/bank?offset=0", signal)).toEqual({ next: 10 });
  expect(send).toHaveBeenCalledWith("/api/bank?offset=0", { signal });
});

it("fails with the status as the cause", async () => {
  send.mockResolvedValue(new Response(null, { status: 503 }));
  await expect(getJson("/api/bank", signal)).rejects.toMatchObject({
    cause: 503,
  });
});

it("fails without a status when the request gets no response", async () => {
  const lost = new TypeError("Failed to fetch");
  send.mockRejectedValue(lost);
  await expect(getJson("/api/bank", signal)).rejects.toBe(lost);
});

it("stops waiting at the request limit", async () => {
  vi.useFakeTimers();
  send.mockReturnValue(new Promise(() => {}));
  const failed = expect(getJson("/api/bank", signal)).rejects.toThrow();
  await vi.advanceTimersByTimeAsync(requestLimitMs);
  await failed;
});
