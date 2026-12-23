import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { secondMs } from "@/lib/dates";

const db = drizzle({
  connection: {
    connectionString:
      process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL,
    lock_timeout: 5 * secondMs,
  },
});
await migrate(db, { migrationsFolder: "drizzle" });
await db.$client.end();
