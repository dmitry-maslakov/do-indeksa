import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import {
  attempts,
  profiles,
  reports,
  taskSessions,
  testSessions,
} from "@/db/schema";
import { dayMs } from "@/lib/dates";
import { track } from "./analytics";
import { getSession } from "./auth";
import { db, type Tx } from "./db";
import { profileMerged } from "./identity-events";
import {
  forgetAdoptionMark,
  forgetGuest,
  guestToken,
  isAdoptionMarked,
  tokenHashOf,
} from "./profile-store";
import { isFromThisRelease } from "./release";

const hasProgress = async (tx: Tx, profileId: string) =>
  (await tx.$count(attempts, eq(attempts.profileId, profileId))) > 0;

export async function mergeGuest(userId: string, token: string) {
  return db.transaction(async (tx) => {
    const [guest] = await tx
      .select({ id: profiles.id, createdAt: profiles.createdAt })
      .from(profiles)
      .where(
        and(
          eq(profiles.tokenHash, tokenHashOf(token)),
          isNull(profiles.userId),
        ),
      )
      .for("update");
    if (!guest) return;
    const [own] = await tx
      .select({ id: profiles.id })
      .from(profiles)
      .where(eq(profiles.userId, userId));
    const guestProgress = await hasProgress(tx, guest.id);
    const guestAgeDays = Math.floor(
      (Date.now() - guest.createdAt.getTime()) / dayMs,
    );
    if (!own) {
      await tx
        .update(profiles)
        .set({ userId, tokenHash: null })
        .where(eq(profiles.id, guest.id));
      return {
        outcome: "claimed",
        from: guest.id,
        to: guest.id,
        guestProgress,
        ownProgress: false,
        guestAgeDays,
      } as const;
    }
    const ownProgress = await hasProgress(tx, own.id);
    await tx
      .update(testSessions)
      .set({ profileId: own.id })
      .where(eq(testSessions.profileId, guest.id));
    await tx
      .update(taskSessions)
      .set({ profileId: own.id })
      .where(eq(taskSessions.profileId, guest.id));
    await tx
      .update(reports)
      .set({ profileId: own.id })
      .where(eq(reports.profileId, guest.id));
    await tx
      .update(profiles)
      .set({
        guestIds: sql`array_append(${profiles.guestIds}, ${guest.id}::uuid)`,
      })
      .where(eq(profiles.id, own.id));
    await tx.delete(profiles).where(eq(profiles.id, guest.id));
    return {
      outcome: "merged",
      from: guest.id,
      to: own.id,
      guestProgress,
      ownProgress,
      guestAgeDays,
    } as const;
  });
}

export async function adoptMarkedGuest() {
  if (!(await isAdoptionMarked())) return;
  const [session, token, canSetCookies] = await Promise.all([
    getSession(),
    guestToken(),
    isFromThisRelease(),
  ]);
  if (!session || !token) {
    if (canSetCookies) await forgetAdoptionMark();
    return;
  }
  const adopted = await mergeGuest(session.user.id, token);
  if (canSetCookies) await forgetGuest();
  if (!adopted) return;
  const { outcome, from, to, guestProgress, ownProgress, guestAgeDays } =
    adopted;
  await track(
    profileMerged,
    {
      outcome,
      from_profile_id: from,
      to_profile_id: to,
      guest_had_progress: guestProgress,
      own_had_progress: ownProgress,
      guest_age_days: guestAgeDays,
    },
    { profileId: to },
  );
  return adopted;
}
