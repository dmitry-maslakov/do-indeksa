"use client";

import { createAuthClient } from "better-auth/client";
import { oneTapClient } from "better-auth/client/plugins";
import { attempt } from "es-toolkit";
import { useEffect } from "react";
import { type BrowserEvents, flush, queueEvent } from "@/lib/analytics-browser";

declare global {
  interface Window {
    google?: { accounts: { id: { cancel: () => void } } };
  }
}

const prompted = "one-tap-prompted";

type PromptClosed = BrowserEvents["sign_in_prompt_closed"];

interface PromptMoment {
  getMomentType?: () => PromptClosed["moment"];
  getDismissedReason?: () => PromptClosed["reason"] | null;
}

interface GoogleOneTapProps {
  clientId: string;
  solved: number;
}

export function GoogleOneTap({ clientId, solved }: GoogleOneTapProps) {
  useEffect(() => {
    const [blocked, before] = attempt(() => {
      const mark = sessionStorage.getItem(prompted);
      sessionStorage.setItem(prompted, "1");
      return mark;
    });
    if (blocked || before) return;
    queueEvent("sign_in_prompt_shown", { from: "one_tap", solved });
    createAuthClient({ plugins: [oneTapClient({ clientId })] }).oneTap({
      onPromptNotification: (moment?: PromptMoment) => {
        const reason = moment?.getDismissedReason?.() ?? undefined;
        if (reason === "credential_returned") return;
        queueEvent("sign_in_prompt_closed", {
          from: "one_tap",
          moment: moment?.getMomentType?.(),
          reason,
        });
      },
      fetchOptions: {
        onRequest: () => {
          flush();
        },
        onSuccess: () => location.reload(),
      },
    });
    return () => window.google?.accounts.id.cancel();
  }, [clientId, solved]);
  return null;
}
