import { afterEach, describe, expect, it, vi } from "vitest";
import { isFromThisRelease } from "./release";

let sent: Record<string, string> = {};
vi.mock("next/headers", () => ({ headers: async () => new Headers(sent) }));

afterEach(() => vi.unstubAllEnvs());

describe("isFromThisRelease", () => {
  it.each([
    { page: "a", server: "a", same: true },
    { page: "a", server: "b", same: false },
    { page: undefined, server: "b", same: false },
    { page: undefined, server: undefined, same: true },
  ])("page $page on server $server: $same", async ({ page, server, same }) => {
    sent = page ? { "x-deployment-id": page } : {};
    vi.stubEnv("NEXT_DEPLOYMENT_ID", server);
    expect(await isFromThisRelease()).toBe(same);
  });
});
