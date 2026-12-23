import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { beforeEach, expect, it, onTestFinished, vi } from "vitest";
import { dayMs, minuteMs } from "@/lib/dates";
import { db } from "@/server/db";
import { analyticsErasures, profiles, session } from "./schema";
import {
  daysAgo,
  seedProfile,
  seedSignIn,
  seedTest,
  seedUser,
  seedVisit,
} from "./seed.fixture";

const eraseAnalytics = vi.hoisted(() =>
  vi.fn(async (_: unknown, ids: string[]) => ({
    profiles: ids.length,
    devices: 0,
  })),
);

vi.mock("./analytics-erasure", () => ({ eraseAnalytics }));

async function cleanUp() {
  vi.resetModules();
  await import("./cleanup.mjs");
}

const taskId = "eks-001";

const histories: Record<string, (id: string, at: Date) => Promise<unknown>> = {
  none: async () => {},
  opened: (id, at) => seedVisit(id, { taskId, at }),
  answered: (id, at) => seedVisit(id, { taskId, at, outcomes: ["wrong"] }),
  revealed: (id, at) => seedVisit(id, { taskId, at, reveal: "hint1" }),
  skipped: (id, at) => seedVisit(id, { taskId, at, skipped: true }),
  tested: seedTest,
};

async function guestsKeptAfter(days: number) {
  const guests = new Map<string, string>();
  for (const [name, seed] of Object.entries(histories)) {
    const id = await seedProfile({ createdAt: daysAgo(days) });
    await seed(id, daysAgo(days));
    guests.set(id, name);
  }
  await cleanUp();
  const kept = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(inArray(profiles.id, [...guests.keys()]));
  return new Set(kept.map(({ id }) => guests.get(id)));
}

beforeEach(() => {
  vi.stubEnv("DATABASE_URL_DIRECT", undefined);
  vi.stubEnv("ANALYTICS_CLEANUP_URL", "http://127.0.0.1:1");
  vi.spyOn(console, "log").mockImplementation(() => {});
});

it("keeps every guest for 30 days", async () => {
  expect(await guestsKeptAfter(29)).toEqual(new Set(Object.keys(histories)));
});

it("keeps guests with a history for 400 days", async () => {
  const kept = new Set(["answered", "revealed", "skipped", "tested"]);
  expect(await guestsKeptAfter(31)).toEqual(kept);
  expect(await guestsKeptAfter(399)).toEqual(kept);
  expect(await guestsKeptAfter(401)).toEqual(new Set());
});

it("counts the time from the last visit and keeps accounts", async () => {
  const createdAt = daysAgo(500);
  const guest = await seedProfile({ createdAt });
  await seedVisit(guest, { taskId, at: daysAgo(1) });
  const account = await seedProfile({ createdAt, userId: await seedUser() });
  await cleanUp();
  expect(
    await db.$count(profiles, inArray(profiles.id, [guest, account])),
  ).toBe(2);
});

it("deletes expired sign-in sessions only", async () => {
  const userId = await seedUser();
  const expired = await seedSignIn(userId, new Date(Date.now() - minuteMs));
  const active = await seedSignIn(userId, new Date(Date.now() + dayMs));
  await cleanUp();
  expect(
    await db
      .select({ id: session.id })
      .from(session)
      .where(inArray(session.id, [expired, active])),
  ).toEqual([{ id: active }]);
});

it("erases the analytics of deleted profiles and their guests only", async () => {
  const deleted = randomUUID();
  const guest = randomUUID();
  const account = await seedProfile({
    userId: await seedUser(),
    guestIds: [randomUUID(), guest],
  });
  const ids: string[] = [deleted, account, guest];
  const queued = inArray(analyticsErasures.profileId, ids);
  onTestFinished(async () => {
    await db.delete(analyticsErasures).where(queued);
  });
  const erasedNow = async () => {
    await cleanUp();
    return eraseAnalytics.mock.lastCall?.[1].filter((id) => ids.includes(id));
  };
  await db
    .insert(analyticsErasures)
    .values(ids.map((profileId) => ({ profileId })));
  expect(await erasedNow()).toEqual([deleted]);
  expect(await db.$count(analyticsErasures, queued)).toBe(2);
  await db.delete(profiles).where(eq(profiles.id, account));
  expect(new Set(await erasedNow())).toEqual(new Set([account, guest]));
  expect(await db.$count(analyticsErasures, queued)).toBe(0);
});
