import { createClient } from "@clickhouse/client";
import { and, eq, inArray, lt, notExists, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { minuteMs } from "@/lib/dates";
import { eraseAnalytics, mergedGuestsByProfile } from "./analytics-erasure";
import { analyticsErasures, profiles, session } from "./schema";

const db = drizzle({
  connection: process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL ?? "",
  casing: "snake_case",
});

const stale = sql`
  select p.id from profiles p
  where p.user_id is null
    and greatest(
      p.created_at,
      (select max(s.last_seen_at) from task_sessions s where s.profile_id = p.id),
      (select max(t.updated_at) from test_sessions t where t.profile_id = p.id)
    ) < now() - case
      when exists (select 1 from attempts a where a.profile_id = p.id)
        or exists (select 1 from reveals r where r.profile_id = p.id)
        or exists (select 1 from skips k where k.profile_id = p.id)
        or exists (select 1 from test_sessions t where t.profile_id = p.id)
      then interval '400 days'
      else interval '30 days'
    end
  limit 1000`;

let removed = 0;
for (;;) {
  const { rowCount } = await db.execute(
    sql`delete from profiles where id in (${stale})`,
  );
  if (!rowCount) break;
  removed += rowCount;
}
console.log(`removed ${removed} guest profiles`);

const { rowCount: expired } = await db
  .delete(session)
  .where(lt(session.expiresAt, new Date()));
console.log(`removed ${expired} expired sessions`);

const analyticsUrl = process.env.ANALYTICS_CLEANUP_URL;
if (analyticsUrl) {
  const client = createClient({
    url: analyticsUrl,
    request_timeout: 10 * minuteMs,
  });
  let filled = 0;
  for (const { id, guests } of await mergedGuestsByProfile(client)) {
    const merged = sql`${sql.param(guests)}::uuid[]`;
    const { rowCount } = await db
      .update(profiles)
      .set({
        guestIds: sql`${profiles.guestIds} || array(select g from unnest(${merged}) g where g <> all(${profiles.guestIds}))`,
      })
      .where(
        and(eq(profiles.id, id), sql`not ${profiles.guestIds} @> ${merged}`),
      );
    filled += rowCount ?? 0;
  }
  console.log(`added merged guest ids to ${filled} profiles`);
  const ids = (
    await db
      .select({ id: analyticsErasures.profileId })
      .from(analyticsErasures)
      .where(
        notExists(
          db
            .select({ id: profiles.id })
            .from(profiles)
            .where(
              or(
                eq(profiles.id, analyticsErasures.profileId),
                sql`${analyticsErasures.profileId} = any(${profiles.guestIds})`,
              ),
            ),
        ),
      )
  ).map(({ id }) => id);
  if (ids.length) {
    const erased = await eraseAnalytics(client, ids);
    await db
      .delete(analyticsErasures)
      .where(inArray(analyticsErasures.profileId, ids));
    console.log(
      `erased analytics of ${erased.profiles} profiles and ${erased.devices} devices`,
    );
  }
  await client.close();
}
await db.$client.end();
