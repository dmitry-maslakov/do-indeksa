"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";

function onConnectionChange(onChange: () => void) {
  addEventListener("online", onChange);
  addEventListener("offline", onChange);
  return () => {
    removeEventListener("online", onChange);
    removeEventListener("offline", onChange);
  };
}

export function LoadFailed() {
  const t = useTranslations("Errors");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const isOnline = useSyncExternalStore(
    onConnectionChange,
    () => navigator.onLine,
    () => true,
  );

  const retry = () => {
    if (navigator.onLine) startTransition(() => router.refresh());
  };

  return (
    <div className="flex flex-col items-start gap-2">
      <p role="alert" className="text-error-text text-sm">
        {t(isOnline ? "unexpected" : "offline")}
      </p>
      <Button
        variant="ghost"
        size="sm"
        className="bg-untouched"
        disabled={pending}
        onClick={retry}
      >
        {t("retry")}
      </Button>
    </div>
  );
}
