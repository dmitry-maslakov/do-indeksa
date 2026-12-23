import { z } from "zod";
import { defineEvent } from "@/lib/analytics-schema";
import { signInSources } from "./sign-up-source";

export const profileCreated = defineEvent("profile_created", {
  kind: z.enum(["guest", "account"]),
});

export const profileMerged = defineEvent("profile_merged", {
  outcome: z.enum(["claimed", "merged"]),
  from_profile_id: z.uuid(),
  to_profile_id: z.uuid(),
  guest_had_progress: z.boolean(),
  own_had_progress: z.boolean(),
  guest_age_days: z.int().min(0),
});

export const signedIn = defineEvent("signed_in", {
  method: z.enum(["google", "one_tap"]),
  from: z.enum(signInSources).optional(),
  new_account: z.boolean(),
  had_guest: z.boolean(),
});

export const accountDeleted = defineEvent("account_deleted", {});
