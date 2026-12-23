import { isNull } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";
import {
  partOutcomes,
  reportKinds,
  sessionKinds,
  storedReveals,
  suggestionReasons,
  type TestRules,
} from "./columns";
import type { TestDraft } from "./test-draft";

export * from "./auth-schema";

const stamp = () => timestamp({ withTimezone: true });

const stampNow = () => stamp().notNull().defaultNow();

export const profiles = pgTable("profiles", {
  id: uuid().primaryKey().defaultRandom(),
  userId: text()
    .unique()
    .references(() => user.id, { onDelete: "cascade" }),
  tokenHash: text().unique(),
  guestIds: uuid().array().notNull().default([]),
  createdAt: stampNow(),
});

const owner = () =>
  uuid()
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" });

export const testKind = pgEnum("test_kind", [
  "official",
  "curated",
  "random",
  "custom",
  "weekly",
]);

export const testSessions = pgTable(
  "test_sessions",
  {
    id: uuid().primaryKey(),
    profileId: owner(),
    examId: text().notNull(),
    kind: testKind().notNull(),
    variantId: text().notNull(),
    taskIds: text().array().notNull(),
    startedAt: stamp().notNull(),
    updatedAt: stampNow(),
    finishedAt: stamp(),
    draft: jsonb().$type<TestDraft>(),
    revision: integer().notNull().default(0),
    rules: jsonb().$type<TestRules>(),
  },
  (t) => [
    unique().on(t.id, t.profileId),
    index().on(t.profileId, t.updatedAt.desc()),
  ],
);

export const partOutcome = pgEnum("part_outcome", partOutcomes);

export const sessionKind = pgEnum("session_kind", sessionKinds);

export const taskSessions = pgTable(
  "task_sessions",
  {
    id: uuid().primaryKey().defaultRandom(),
    profileId: owner(),
    taskId: text().notNull(),
    testSessionId: uuid(),
    kind: sessionKind().notNull(),
    tz: text(),
    startedAt: stampNow(),
    lastSeenAt: stampNow(),
  },
  (t) => [
    unique().on(t.id, t.profileId, t.taskId),
    index().on(t.profileId, t.taskId, t.startedAt.desc()),
    index().on(t.testSessionId),
    foreignKey({
      columns: [t.testSessionId, t.profileId],
      foreignColumns: [testSessions.id, testSessions.profileId],
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
  ],
);

const inTaskSession = (t: {
  sessionId: AnyPgColumn;
  profileId: AnyPgColumn;
  taskId: AnyPgColumn;
}) =>
  foreignKey({
    columns: [t.sessionId, t.profileId, t.taskId],
    foreignColumns: [
      taskSessions.id,
      taskSessions.profileId,
      taskSessions.taskId,
    ],
  })
    .onDelete("cascade")
    .onUpdate("cascade");

export const attempts = pgTable(
  "attempts",
  {
    id: uuid().primaryKey().defaultRandom(),
    profileId: owner(),
    taskId: text().notNull(),
    sessionId: uuid().notNull(),
    clientId: uuid().notNull().defaultRandom(),
    answers: text().array().notNull(),
    outcomes: partOutcome().array().notNull(),
    correct: boolean().notNull(),
    difficulty: smallint().notNull(),
    keyRev: text().notNull(),
    checker: smallint().notNull(),
    afterShown: boolean().notNull().default(false),
    createdAt: stampNow(),
  },
  (t) => [
    index().on(t.profileId, t.createdAt.desc()),
    index().on(t.profileId, t.taskId, t.createdAt.desc()),
    index().on(t.sessionId),
    unique().on(t.profileId, t.clientId),
    inTaskSession(t),
  ],
);

export const sets = pgTable(
  "sets",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    code: text().unique(),
    taskIds: text().array().notNull(),
    createdAt: stampNow(),
  },
  (t) => [uniqueIndex().on(t.taskIds).where(isNull(t.code))],
);

export const revealPart = pgEnum("reveal_part", storedReveals);

export const reveals = pgTable(
  "reveals",
  {
    id: uuid().primaryKey().defaultRandom(),
    profileId: owner(),
    taskId: text().notNull(),
    sessionId: uuid().notNull(),
    part: revealPart().notNull(),
    createdAt: stampNow(),
  },
  (t) => [
    index().on(t.profileId, t.taskId, t.createdAt.desc()),
    index().on(t.sessionId),
    inTaskSession(t),
  ],
);

export const skips = pgTable(
  "skips",
  {
    id: uuid().primaryKey().defaultRandom(),
    profileId: owner(),
    taskId: text().notNull(),
    sessionId: uuid().notNull(),
    createdAt: stampNow(),
  },
  (t) => [
    index().on(t.profileId, t.taskId, t.createdAt.desc()),
    index().on(t.sessionId),
    inTaskSession(t),
  ],
);

export const suggestionReason = pgEnum("suggestion_reason", suggestionReasons);

export const suggestions = pgTable(
  "suggestions",
  {
    id: uuid().primaryKey().defaultRandom(),
    profileId: owner(),
    topic: text().notNull(),
    reason: suggestionReason().notNull(),
    shownAt: stampNow(),
    openedAt: stamp(),
  },
  (t) => [index().on(t.profileId, t.topic, t.shownAt.desc())],
);

export const reportKind = pgEnum("report_kind", reportKinds);

export const reports = pgTable("reports", {
  id: uuid().primaryKey().defaultRandom(),
  taskId: text().notNull(),
  kind: reportKind().notNull(),
  message: text().notNull(),
  profileId: uuid().references(() => profiles.id, { onDelete: "set null" }),
  createdAt: stampNow(),
});

export const analyticsErasures = pgTable("analytics_erasures", {
  profileId: uuid().primaryKey(),
  requestedAt: stampNow(),
});
