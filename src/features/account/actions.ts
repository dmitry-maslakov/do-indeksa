"use server";

import { z } from "zod";
import { analyticsOptedIn, analyticsOptedOut } from "@/lib/site-events";
import { baseClient } from "@/server/action-client";
import { adoptMarkedGuest } from "@/server/adopt";
import { setAnalyticsConsent, track } from "@/server/analytics";
import { refreshPage, requireThisRelease } from "@/server/release";

export const adoptGuest = baseClient.action(async () => {
  const adopted = await adoptMarkedGuest();
  await refreshPage();
  return Boolean(adopted?.guestProgress && adopted.ownProgress);
});

export const setAnalytics = baseClient
  .inputSchema(z.object({ on: z.boolean() }))
  .action(async ({ parsedInput: { on } }) => {
    await requireThisRelease();
    if (on) {
      await setAnalyticsConsent(true);
      await track(analyticsOptedIn, {}, { anonymous: true });
    } else {
      await track(analyticsOptedOut, {}, { anonymous: true });
      await setAnalyticsConsent(false);
    }
  });
