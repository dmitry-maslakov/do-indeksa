"use client";

import { useOffline } from "next/offline";
import { useTranslations } from "next-intl";
import { useEffect, useEffectEvent } from "react";
import { toast } from "sonner";
import { secondMs } from "@/lib/dates";

const id = "offline";
const showAfterMs = secondMs / 2;

export function OfflineToast() {
  const t = useTranslations("Errors");
  const offline = useOffline();
  const show = useEffectEvent(() =>
    toast(t("waiting"), { id, duration: Number.POSITIVE_INFINITY }),
  );
  useEffect(() => {
    if (!offline) return;
    const timer = setTimeout(show, showAfterMs);
    return () => {
      clearTimeout(timer);
      toast.dismiss(id);
    };
  }, [offline]);
  return null;
}
