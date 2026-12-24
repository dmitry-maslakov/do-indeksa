import { getOAuthState } from "better-auth/api";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { track } from "./analytics";
import { auth, getSession } from "./auth";
import { ensureProfileOf, guestToken, markGuestToAdopt } from "./profile-store";
import { reportServerError } from "./report";

vi.mock("./analytics", () => ({ track: vi.fn() }));
vi.mock("./profile-store", () => ({
  ensureProfileOf: vi.fn(),
  guestToken: vi.fn(),
  markGuestToAdopt: vi.fn(),
}));
vi.mock("./report", () => ({ reportServerError: vi.fn() }));
vi.mock("./db", () => ({ db: {} }));
vi.mock("next/cache", () => ({ io: vi.fn() }));
let sent: Record<string, string> = {};
vi.mock("next/headers", () => ({ headers: async () => new Headers(sent) }));
vi.mock("./env", () => ({
  env: {
    BETTER_AUTH_URL: "http://localhost:3000",
    BETTER_AUTH_SECRET: "test-only-secret-test-only-secret",
    GOOGLE_CLIENT_ID: "id",
    GOOGLE_CLIENT_SECRET: "secret",
  },
}));
vi.mock("better-auth/api", async (original) => ({
  ...(await original()),
  getOAuthState: vi.fn(),
}));

const { user, session } = auth.options.databaseHooks;
const signUp = () => user.create.after({ id: "u1" } as never);
const signIn = (path: string) =>
  session.create.after({ userId: "u1" } as never, { path } as never);
const signedIn = (props: object, profileId: string) =>
  expect(track).toHaveBeenLastCalledWith(
    expect.objectContaining({ name: "signed_in" }),
    props,
    { profileId },
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getOAuthState).mockResolvedValue(null);
  vi.mocked(guestToken).mockResolvedValue(undefined);
  vi.mocked(ensureProfileOf).mockResolvedValue({ id: "own" });
});

afterEach(() => vi.unstubAllEnvs());

describe("signed_in", () => {
  it("records a new account with its source and its guest profile", async () => {
    vi.mocked(getOAuthState).mockResolvedValue({ from: "task" } as never);
    vi.mocked(guestToken).mockResolvedValue("token");
    vi.mocked(ensureProfileOf).mockResolvedValue({ id: "guest" });
    await signUp();
    await signIn("/callback/:id");
    signedIn(
      { method: "google", from: "task", new_account: true, had_guest: true },
      "guest",
    );
    expect(ensureProfileOf).toHaveBeenCalledWith("u1", "token");
    expect(track).toHaveBeenCalledTimes(1);
  });

  it("records the profile created for a new account first", async () => {
    vi.mocked(ensureProfileOf).mockResolvedValue({
      id: "new",
      created: "account",
    });
    await signUp();
    await signIn("/callback/:id");
    expect(track).toHaveBeenCalledTimes(2);
    expect(track).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ name: "profile_created" }),
      { kind: "account" },
      { profileId: "new" },
    );
    signedIn({ method: "google", new_account: true, had_guest: false }, "new");
  });

  it("records a returning One Tap sign-in", async () => {
    await signIn("/one-tap/callback");
    signedIn(
      { method: "one_tap", new_account: false, had_guest: false },
      "own",
    );
  });

  it("lets the sign-in go on when the profile cannot be created", async () => {
    vi.mocked(ensureProfileOf).mockRejectedValue(new Error("db down"));
    await expect(signIn("/callback/:id")).resolves.toBeUndefined();
    expect(reportServerError).toHaveBeenCalled();
  });
});

describe("guest adoption", () => {
  it("marks the guest for adoption when signing in with a guest cookie", async () => {
    vi.mocked(guestToken).mockResolvedValue("token");
    await signIn("/one-tap/callback");
    expect(markGuestToAdopt).toHaveBeenCalled();
  });

  it("leaves no mark without a guest cookie", async () => {
    await signIn("/callback/:id");
    expect(markGuestToAdopt).not.toHaveBeenCalled();
  });
});

describe("getSession", () => {
  it.each([
    {
      from: "a page of another release",
      id: "old",
      action: false,
      kept: false,
    },
    { from: "an action of this release", id: "new", action: true, kept: false },
    {
      from: "an action of another release",
      id: "old",
      action: true,
      kept: true,
    },
  ])("keeps the session cookie: $kept in $from", async (request) => {
    vi.stubEnv("NEXT_DEPLOYMENT_ID", "new");
    sent = {
      "x-deployment-id": request.id,
      ...(request.action && { "next-action": "1" }),
    };
    const read = vi.spyOn(auth.api, "getSession").mockResolvedValue(null);
    await getSession();
    expect(read).toHaveBeenCalledWith(
      expect.objectContaining({ query: { disableRefresh: request.kept } }),
    );
  });
});
