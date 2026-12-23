"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { analyticsOptedIn, analyticsOptedOut } from "@/lib/site-events";
import { baseClient } from "@/server/action-client";
import { adoptMarkedGuest } from "@/server/adopt";
import { setAnalyticsConsent, track } from "@/server/analytics";

export const adoptGuest = baseClient.action(async () => {
  const adopted = await adoptMarkedGuest();
  refresh();
  return Boolean(adopted?.guestProgress && adopted.ownProgress);
});

export const setAnalytics = baseClient
  .inputSchema(z.object({ on: z.boolean() }))
  .action(async ({ parsedInput: { on } }) => {
    if (on) {
      await setAnalyticsConsent(true);
      await track(analyticsOptedIn, {}, { anonymous: true });
    } else {
      await track(analyticsOptedOut, {}, { anonymous: true });
      await setAnalyticsConsent(false);
    }
  });
