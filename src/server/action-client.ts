import "server-only";
import { attemptAsync } from "es-toolkit";
import { isbot } from "isbot";
import { headers } from "next/headers";
import { createSafeActionClient, returnServerError } from "next-safe-action";
import { actionFailed } from "@/lib/site-events";
import { adoptMarkedGuest } from "./adopt";
import { track } from "./analytics";
import { profileCreated } from "./identity-events";
import { ensureProfile, findProfileId } from "./profile";
import { isFromThisRelease } from "./release";
import { reportServerError } from "./report";

export type ServerError = "unexpected" | "bot" | "outdated";

export const baseClient = createSafeActionClient({
  handleServerError: async (error, { ctx }): Promise<ServerError> => {
    reportServerError(error);
    await track(actionFailed, { reason: "unexpected", error: error.name }, ctx);
    return "unexpected";
  },
})
  .use(async ({ next }) => {
    const result = await next();
    if (result.validationErrors && !(await isFromThisRelease())) {
      result.validationErrors = undefined;
      result.serverError = "outdated";
    }
    return result;
  })
  .use(async ({ next }) => {
    if (isbot((await headers()).get("user-agent"))) {
      await track(actionFailed, { reason: "bot" });
      returnServerError("bot");
    }
    return next();
  });

const adoptingClient = baseClient.use(async ({ next }) => {
  const [error] = await attemptAsync(adoptMarkedGuest);
  if (error) reportServerError(error);
  return next();
});

export const actionClient = adoptingClient.use(async ({ next }) => {
  const profile = await ensureProfile();
  if (!profile) returnServerError("unexpected");
  const { id, created } = profile;
  if (created)
    await track(profileCreated, { kind: created }, { profileId: id });
  return next({ ctx: { profileId: id } });
});

export const knownProfileClient = adoptingClient.use(async ({ next }) =>
  next({ ctx: { profileId: await findProfileId() } }),
);
