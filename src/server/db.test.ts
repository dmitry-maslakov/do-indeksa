import { inspect } from "node:util";
import { sql } from "drizzle-orm";
import { DatabaseError, Pool } from "pg";
import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "./db";

vi.mock("./env", () => ({
  env: { DATABASE_URL: "postgres://a:b@127.0.0.1:1/x" },
}));

describe("database errors", () => {
  it("name the query and the cause without the parameters", async () => {
    const error: Error = await db.execute(sql`select ${"known-value"}`).then(
      () => expect.unreachable(),
      (reason) => reason,
    );
    for (const text of [error.message, error.stack, inspect(error)]) {
      expect(text).toContain("Failed query: select $1");
      expect(text).not.toContain("known-value");
    }
    expect(inspect(error)).toContain("ECONNREFUSED");
  });

  it("keep the code and leave out the detail", () => {
    const error = new DatabaseError("duplicate key", 1, "error");
    error.code = "23505";
    error.detail = "Key (a)=(known-value) already exists.";
    expect(inspect(error)).toContain("23505");
    expect(inspect(error)).not.toContain("known-value");
  });
});

describe("a transaction", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function connect(failing?: string) {
    const sent: string[] = [];
    const release = vi.fn();
    const query = async ({ text }: { text: string }) => {
      sent.push(text);
      if (text === failing) throw new Error("timeout");
      return { rows: [], rowCount: 0 };
    };
    vi.spyOn(Pool.prototype, "connect").mockImplementation(async () => ({
      query,
      release,
    }));
    return { sent, release };
  }

  const work = () => db.transaction((tx) => tx.execute(sql`select 1`));
  const timeouts = expect.stringMatching(/statement_timeout.*lock_timeout/s);

  it("limits its statements and returns the connection to the pool", async () => {
    const { sent, release } = connect();
    await work();
    expect(sent).toEqual(["begin", timeouts, "select 1", "commit"]);
    expect(release.mock.calls).toEqual([[false]]);
  });

  it.each([
    ["begin", ["begin"]],
    ["select 1", ["begin", timeouts, "select 1", "rollback"]],
    ["commit", ["begin", timeouts, "select 1", "commit", "rollback"]],
  ])("closes the connection after a failed %s", async (failing, queries) => {
    const { sent, release } = connect(failing);
    await expect(work()).rejects.toThrow(`Failed query: ${failing}`);
    expect(sent).toEqual(queries);
    expect(release.mock.calls).toEqual([[true]]);
  });

  it("passes on the error of its callback and closes the connection", async () => {
    const { release } = connect();
    const error = new Error("reveal was not saved");
    await expect(db.transaction(() => Promise.reject(error))).rejects.toBe(
      error,
    );
    expect(release.mock.calls).toEqual([[true]]);
  });
});

it("shares one pool between copies of the module in production", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubGlobal("pool", undefined);
  vi.resetModules();
  const first = await import("./db");
  vi.resetModules();
  const second = await import("./db");
  expect(first.db).not.toBe(second.db);
  expect(first.db.$client).toBe(second.db.$client);
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
