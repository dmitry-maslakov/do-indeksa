import "server-only";
import { betterAuth, type HookEndpointContext } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { isAPIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { oAuthProxy, oneTap } from "better-auth/plugins";
import { io } from "next/cache";
import { headers } from "next/headers";
import { cache } from "react";
import { analyticsErasures } from "@/db/schema";
import { daySeconds } from "@/lib/dates";
import { track } from "./analytics";
import { db } from "./db";
import { env } from "./env";
import { accountDeleted, profileCreated, signedIn } from "./identity-events";
import {
  ensureProfileOf,
  guestToken,
  markGuestToAdopt,
  profileIdsOf,
} from "./profile-store";
import { isFromThisRelease } from "./release";
import { reportServerError } from "./report";
import { isOneTap, signInSource, signUpSource } from "./sign-up-source";

const signUps = new Set<string>();

const withoutTokens = async () => ({
  data: {
    accessToken: null,
    refreshToken: null,
    idToken: null,
    accessTokenExpiresAt: null,
    refreshTokenExpiresAt: null,
  },
});

function nextCookiesOnRefresh() {
  const { hooks, ...plugin } = nextCookies();
  return {
    ...plugin,
    hooks: {
      ...hooks,
      after: hooks.after.map((hook) => ({
        ...hook,
        matcher: (ctx: HookEndpointContext) => !ctx.query?.disableRefresh,
      })),
    },
  };
}

export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, { provider: "pg" }),
  socialProviders: {
    google: {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
    },
  },
  session: {
    expiresIn: 30 * daySeconds,
    updateAge: daySeconds,
    cookieCache: { enabled: true, maxAge: 300 },
  },
  user: {
    deleteUser: {
      enabled: true,
      beforeDelete: async (user) => {
        const ids = await profileIdsOf(user.id);
        if (ids.length)
          await db
            .insert(analyticsErasures)
            .values(ids.map((profileId) => ({ profileId })))
            .onConflictDoNothing();
      },
      afterDelete: () => track(accountDeleted, {}, { anonymous: true }),
    },
    additionalFields: {
      signUpSource: {
        type: "string",
        required: false,
        input: false,
        returned: false,
      },
    },
  },
  databaseHooks: {
    account: {
      create: { before: withoutTokens },
      update: { before: withoutTokens },
    },
    user: {
      create: {
        before: async (user, ctx) => ({
          data: { ...user, signUpSource: await signUpSource(ctx?.path) },
        }),
        after: async (user) => {
          signUps.add(user.id);
        },
      },
    },
    session: {
      create: {
        after: async ({ userId }, ctx) => {
          const newAccount = signUps.delete(userId);
          try {
            const token = await guestToken();
            if (token) await markGuestToAdopt();
            const { id, created } = await ensureProfileOf(userId, token);
            if (created)
              await track(profileCreated, { kind: created }, { profileId: id });
            await track(
              signedIn,
              {
                method: isOneTap(ctx?.path) ? "one_tap" : "google",
                from: await signInSource(),
                new_account: newAccount,
                had_guest: Boolean(token),
              },
              { profileId: id },
            );
          } catch (error) {
            reportServerError(error);
          }
        },
      },
    },
  },
  advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
  telemetry: { enabled: false },
  onAPIError: {
    onError: (error) => {
      if (!isAPIError(error) || error.status === "INTERNAL_SERVER_ERROR")
        reportServerError(error);
    },
  },
  plugins: [
    nextCookiesOnRefresh(),
    oneTap(),
    ...(env.OAUTH_PROXY_SECRET
      ? [
          oAuthProxy({
            productionURL: env.OAUTH_PROXY_URL,
            currentURL: env.BETTER_AUTH_URL,
            secret: env.OAUTH_PROXY_SECRET,
          }),
        ]
      : []),
  ],
});

export const getSession = cache(async () => {
  await io();
  const sent = await headers();
  const disableRefresh =
    sent.has("next-action") && !(await isFromThisRelease());
  return auth.api.getSession({ headers: sent, query: { disableRefresh } });
});
