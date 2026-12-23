import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { profiles } from "@/db/schema";
import { adoptGuestCookie, profileCookie } from "@/lib/cookies";
import { daySeconds } from "@/lib/dates";
import { forwardedActionHeader } from "@/lib/routes";
import { getSession } from "./auth";
import { db } from "./db";
import { requireThisRelease } from "./release";

export const noId = "00000000-0000-0000-0000-000000000000";
const profileCookieAge = 400 * daySeconds;
const profileCookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
} as const;

interface EnsuredProfile {
  id: string;
  created?: "guest" | "account";
}

export const tokenHashOf = (token: string) =>
  createHash("sha256").update(token).digest("base64url");

async function accountProfileOf(userId: string) {
  const [found] = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.userId, userId));
  return found?.id;
}

async function createAccountProfile(userId: string): Promise<EnsuredProfile> {
  const [profile] = await db
    .insert(profiles)
    .values({ userId })
    .onConflictDoUpdate({ target: profiles.userId, set: { userId } })
    .returning({ id: profiles.id, inserted: sql<boolean>`xmax = 0` });
  if (!profile) throw new Error("profile was not created");
  return { id: profile.id, created: profile.inserted ? "account" : undefined };
}

async function guestProfileOf(token: string) {
  const [found] = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(
      and(eq(profiles.tokenHash, tokenHashOf(token)), isNull(profiles.userId)),
    );
  return found?.id;
}

async function createGuestProfile(): Promise<EnsuredProfile> {
  await requireThisRelease();
  const token = randomBytes(32).toString("base64url");
  const [profile] = await db
    .insert(profiles)
    .values({ tokenHash: tokenHashOf(token) })
    .returning({ id: profiles.id });
  if (!profile) throw new Error("guest profile was not created");
  (await cookies()).set(profileCookie, token, {
    ...profileCookieOptions,
    maxAge: profileCookieAge,
  });
  return { id: profile.id, created: "guest" };
}

export async function guestToken() {
  return (await cookies()).get(profileCookie)?.value;
}

export async function markGuestToAdopt() {
  (await cookies()).set(adoptGuestCookie, "1", {
    secure: true,
    sameSite: "lax",
    maxAge: profileCookieAge,
  });
}

export async function isAdoptionMarked() {
  return (await cookies()).has(adoptGuestCookie);
}

export async function forgetAdoptionMark() {
  (await cookies()).delete(adoptGuestCookie);
}

export async function forgetGuest() {
  (await cookies()).set(profileCookie, "", {
    ...profileCookieOptions,
    maxAge: 0,
  });
  await forgetAdoptionMark();
}

async function profileIdOf(userId?: string, token?: string) {
  const own = userId && (await accountProfileOf(userId));
  if (own) return own;
  return token ? guestProfileOf(token) : undefined;
}

export async function profileIdsOf(userId: string) {
  const [own] = await db
    .select({ id: profiles.id, guestIds: profiles.guestIds })
    .from(profiles)
    .where(eq(profiles.userId, userId));
  return own ? [own.id, ...own.guestIds] : [];
}

export async function ensureProfileOf(
  userId: string,
  token?: string,
): Promise<EnsuredProfile> {
  const id = await profileIdOf(userId, token);
  return id ? { id } : createAccountProfile(userId);
}

export const findProfileId = cache(async () => {
  const [session, token] = await Promise.all([getSession(), guestToken()]);
  return profileIdOf(session?.user.id, token);
});

export const getProfileId = async () => (await findProfileId()) ?? noId;

const dropsCookies = async () => (await headers()).has(forwardedActionHeader);

export async function ensureProfile(): Promise<EnsuredProfile | undefined> {
  const found = await findProfileId();
  if (found) return { id: found };
  const session = await getSession();
  if (session) return createAccountProfile(session.user.id);
  return (await dropsCookies()) ? undefined : createGuestProfile();
}
