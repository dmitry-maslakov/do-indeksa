"use client";

import { noop } from "es-toolkit";
import { useTranslations } from "next-intl";
import { useOptimisticAction } from "next-safe-action/hooks";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { setAnalytics } from "@/features/account/actions";
import { analyticsConsent, flush } from "@/lib/analytics-browser";
import { type ActionError, useErrorText } from "@/lib/use-error-text";

const subscribe = () => noop;

export function AnalyticsToggle() {
  const t = useTranslations("Privacy");
  const consent = useSyncExternalStore(
    subscribe,
    analyticsConsent,
    () => undefined,
  );
  const [error, setError] = useState<ActionError>();
  const errorText = useErrorText();
  const { execute, optimisticState, isPending, hasErrored } =
    useOptimisticAction(setAnalytics, {
      currentState: consent,
      updateFn: (_, { on }) => (on ? "on" : "off"),
      onError: ({ error }) => setError(error),
    });

  if (!optimisticState) return null;
  if (optimisticState === "gpc")
    return <p className="text-sm text-subtle">{t("analyticsGpc")}</p>;
  const on = optimisticState === "on";
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        disabled={isPending}
        onClick={async () => {
          await flush();
          execute({ on: !on });
        }}
      >
        {t(on ? "analyticsTurnOff" : "analyticsTurnOn")}
      </Button>
      {hasErrored && (
        <p role="alert" className="text-error-text text-sm">
          {errorText(error)}
        </p>
      )}
    </>
  );
}
