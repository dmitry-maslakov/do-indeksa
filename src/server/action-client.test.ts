import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { actionFailed } from "@/lib/site-events";
import { actionClient, knownProfileClient } from "./action-client";
import { adoptMarkedGuest } from "./adopt";
import { track } from "./analytics";
import { ensureProfile, findProfileId } from "./profile";

vi.mock("./adopt", () => ({ adoptMarkedGuest: vi.fn() }));
vi.mock("./analytics", () => ({ track: vi.fn() }));
vi.mock("./profile", () => ({
  ensureProfile: vi.fn(),
  findProfileId: vi.fn(),
}));

const browser = "Mozilla/5.0 (X11; Linux x86_64) Chrome/141.0 Safari/537.36";
let userAgent = browser;
vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({ "user-agent": userAgent, "x-deployment-id": "old" }),
}));

const input = z.object({ n: z.number() });
const handler = vi.fn(async ({ ctx }: { ctx: { profileId: string } }) => ({
  profileId: ctx.profileId,
}));

const action = actionClient.inputSchema(input).action(handler);

beforeEach(() => {
  userAgent = browser;
  handler.mockClear();
  vi.mocked(track).mockClear();
  vi.mocked(ensureProfile).mockResolvedValue({ id: "p1" });
});

afterEach(() => vi.unstubAllEnvs());

describe("action clients", () => {
  it("passes the profile id to the action", async () => {
    expect(await action({ n: 1 })).toEqual({ data: { profileId: "p1" } });
    expect(track).not.toHaveBeenCalled();
  });

  it("merges a marked guest before it gets a profile", async () => {
    const steps: string[] = [];
    vi.mocked(adoptMarkedGuest).mockImplementation(async () => {
      steps.push("merge");
      return undefined;
    });
    vi.mocked(ensureProfile).mockImplementation(async () => {
      steps.push("ensure");
      return { id: "p1" };
    });
    vi.mocked(findProfileId).mockImplementation(async () => {
      steps.push("find");
      return "p1";
    });
    await action({ n: 1 });
    await knownProfileClient.action(async () => {})();
    expect(steps).toEqual(["merge", "ensure", "merge", "find"]);
  });

  it("runs the action when the merge fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(adoptMarkedGuest).mockRejectedValueOnce(new Error("no merge"));
    expect(await action({ n: 1 })).toEqual({ data: { profileId: "p1" } });
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({ message: "no merge" }),
    );
    log.mockRestore();
  });

  it("records a profile the action created", async () => {
    vi.mocked(ensureProfile).mockResolvedValue({ id: "p2", created: "guest" });
    await action({ n: 1 });
    expect(track).toHaveBeenCalledWith(
      expect.objectContaining({ name: "profile_created" }),
      { kind: "guest" },
      { profileId: "p2" },
    );
  });

  it("asks to repeat an action that cannot get a profile", async () => {
    vi.mocked(ensureProfile).mockResolvedValue(undefined);
    expect(await action({ n: 1 })).toEqual({ serverError: "unexpected" });
    expect(handler).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalled();
  });

  it("refuses a crawler before it gets a profile", async () => {
    userAgent =
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
    expect(await action({ n: 1 })).toEqual({ serverError: "bot" });
    expect(ensureProfile).not.toHaveBeenCalled();
    expect(track).toHaveBeenCalledWith(actionFailed, { reason: "bot" });
  });

  it("logs an unexpected error and returns only its code", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = actionClient.action(async () => {
      throw new TypeError("database is down");
    });
    expect(await failing()).toEqual({ serverError: "unexpected" });
    expect(track).toHaveBeenCalledWith(
      actionFailed,
      { reason: "unexpected", error: "TypeError" },
      { profileId: "p1" },
    );
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({ message: "database is down" }),
    );
    log.mockRestore();
  });

  it("returns validation errors for invalid input", async () => {
    vi.stubEnv("NEXT_DEPLOYMENT_ID", "old");
    const result = await action({ n: "x" } as never);
    expect(result.validationErrors).toBeDefined();
    expect(handler).not.toHaveBeenCalled();
  });

  it("calls a page of another release with invalid input outdated", async () => {
    vi.stubEnv("NEXT_DEPLOYMENT_ID", "new");
    expect(await action({ n: "x" } as never)).toEqual({
      serverError: "outdated",
    });
    expect(handler).not.toHaveBeenCalled();
  });
});
