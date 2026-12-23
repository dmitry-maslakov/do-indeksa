ALTER TABLE "attempts" ADD COLUMN "after_shown" boolean DEFAULT false NOT NULL;--> statement-breakpoint
WITH "events" AS (
  SELECT a."id" AS "attempt_id", a."profile_id", a."task_id", a."created_at" AS "at", false AS "shown"
  FROM "attempts" a JOIN "task_sessions" s ON s."id" = a."session_id"
  WHERE s."kind" <> 'mock'
  UNION ALL
  SELECT NULL, r."profile_id", r."task_id", r."created_at", r."part" IN ('answer', 'solution')
  FROM "reveals" r JOIN "task_sessions" s ON s."id" = r."session_id"
  WHERE s."kind" <> 'mock'
  UNION ALL
  SELECT NULL, k."profile_id", k."task_id", k."created_at", false
  FROM "skips" k JOIN "task_sessions" s ON s."id" = k."session_id"
  WHERE s."kind" <> 'mock'
), "breaks" AS (
  SELECT *, "at" - lag("at") OVER (PARTITION BY "profile_id", "task_id" ORDER BY "at") >= interval '1 hour' AS "after_break"
  FROM "events"
), "numbered" AS (
  SELECT *, count(*) FILTER (WHERE "after_break") OVER (PARTITION BY "profile_id", "task_id" ORDER BY "at") AS "sitting"
  FROM "breaks"
), "sittings" AS (
  SELECT *, min("at") FILTER (WHERE "shown") OVER (PARTITION BY "profile_id", "task_id", "sitting") AS "shown_at"
  FROM "numbered"
)
UPDATE "attempts" SET "after_shown" = true
FROM "sittings"
WHERE "attempts"."id" = "sittings"."attempt_id"
  AND "sittings"."at" > "sittings"."shown_at"
  AND "attempts"."outcomes" && ARRAY['right', 'wrong']::"part_outcome"[];
