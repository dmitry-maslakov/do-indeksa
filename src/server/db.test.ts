import { inspect } from "node:util";
import { sql } from "drizzle-orm";
import { DatabaseError } from "pg";
import { describe, expect, it, vi } from "vitest";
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
