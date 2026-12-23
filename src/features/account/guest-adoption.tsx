"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useEffectEvent } from "react";
import { toast } from "sonner";
import { adoptGuestCookie, readCookie } from "@/lib/cookies";
import { adoptGuest } from "./actions";

export function GuestAdoption() {
  const t = useTranslations("UserMenu");
  const queryClient = useQueryClient();
  const adopt = useEffectEvent(async () => {
    const merge = adoptGuest();
    history.replaceState(null, "", location.href);
    const result = await merge;
    queryClient.resetQueries();
    if (result?.data) toast.success(t("merged"));
  });
  useEffect(() => {
    if (readCookie(adoptGuestCookie)) queueMicrotask(adopt);
  }, []);
  return null;
}
