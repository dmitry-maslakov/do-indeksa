import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { noId } from "@/db/columns";
import { forwardedActionHeader } from "@/lib/routes";
import { getSession } from "./auth";
import {
  createAccountProfile,
  createGuestProfile,
  type EnsuredProfile,
  guestToken,
  profileIdOf,
} from "./profile-store";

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
