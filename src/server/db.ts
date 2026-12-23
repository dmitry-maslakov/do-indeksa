import "server-only";
import { DrizzleQueryError, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { noop } from "es-toolkit";
import { DatabaseError, Pool } from "pg";
import * as schema from "@/db/schema";
import { minuteMs, secondMs } from "@/lib/dates";
import { env } from "./env";
import { reportServerError } from "./report";

Object.defineProperty(DrizzleQueryError.prototype, "params", {
  configurable: true,
  set(this: DrizzleQueryError) {
    this.message = `Failed query: ${this.query}`;
  },
});
Object.defineProperty(DatabaseError.prototype, "detail", {
  configurable: true,
  set: noop,
});

const globalForDb = globalThis as unknown as { pool?: Pool };

const pool =
  globalForDb.pool ??
  new Pool({
    connectionString: env.DATABASE_URL,
    max: 5,
    connectionTimeoutMillis: 5 * secondMs,
    idleTimeoutMillis: 4 * minuteMs,
    query_timeout: 10 * secondMs,
  }).on("error", reportServerError);

if (process.env.NODE_ENV !== "production") globalForDb.pool = pool;

const options = { schema, casing: "snake_case" } as const;

export const db = drizzle({ client: pool, ...options });

const transactionTimeouts = sql`select
  set_config('statement_timeout', ${String(8 * secondMs)}, true),
  set_config('lock_timeout', ${String(5 * secondMs)}, true)`;

db.transaction = async (run, config) => {
  const client = await pool.connect();
  let failed = true;
  try {
    const result = await drizzle({ client, ...options }).transaction(
      async (tx) => {
        await tx.execute(transactionTimeouts);
        return run(tx);
      },
      config,
    );
    failed = false;
    return result;
  } finally {
    client.release(failed);
  }
};

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
