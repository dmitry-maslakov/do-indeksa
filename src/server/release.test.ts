import { refresh } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isFromThisRelease, refreshPage, requireThisRelease } from "./release";

let sent: Record<string, string> = {};
vi.mock("next/headers", () => ({ headers: async () => new Headers(sent) }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const open = (page?: string, server?: string) => {
  sent = page ? { "x-deployment-id": page } : {};
  vi.stubEnv("NEXT_DEPLOYMENT_ID", server);
};

beforeEach(() => vi.mocked(refresh).mockClear());
afterEach(() => vi.unstubAllEnvs());

describe("isFromThisRelease", () => {
  it.each([
    { page: "a", server: "a", same: true },
    { page: "a", server: "b", same: false },
    { page: undefined, server: "b", same: false },
    { page: undefined, server: undefined, same: true },
  ])("page $page on server $server: $same", async ({ page, server, same }) => {
    open(page, server);
    expect(await isFromThisRelease()).toBe(same);
  });
});

describe("a page of this release", () => {
  beforeEach(() => open("a", "a"));

  it("is refreshed", async () => {
    await refreshPage();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("is accepted", async () => {
    await expect(requireThisRelease()).resolves.toBeUndefined();
  });
});

describe("a page of another release", () => {
  beforeEach(() => open("a", "b"));

  it("is not refreshed", async () => {
    await refreshPage();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("is refused", async () => {
    await expect(requireThisRelease()).rejects.toThrow();
  });
});
