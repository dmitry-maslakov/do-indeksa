"use client";

import { noop } from "es-toolkit";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { buttonVariants } from "@/components/ui/button";
import { secondMs } from "@/lib/dates";

const id = "load-notice";
const hydrationMs = 5 * secondMs;
const currentAddress = "";

const showAfterLoad = `addEventListener("load",function(){setTimeout(function(){var notice=document.getElementById("${id}");if(notice)notice.setAttribute("data-shown","")},${hydrationMs})})`;

export function LoadNotice() {
  const t = useTranslations("Errors");
  const started = useSyncExternalStore(
    () => noop,
    () => true,
    () => false,
  );
  if (started) return null;

  return (
    <>
      <div
        id={id}
        role="alert"
        data-nosnippet
        className="fixed inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-60 mx-auto hidden max-w-md flex-wrap items-center gap-3 rounded-xl border bg-popover p-4 text-sm shadow-card noscript:flex data-shown:flex print:hidden!"
      >
        <p className="flex-1 basis-48">{t("incomplete")}</p>
        <a
          href={currentAddress}
          className={buttonVariants({ size: "sm", variant: "lime" })}
        >
          {t("reload")}
        </a>
      </div>
      <script>{showAfterLoad}</script>
    </>
  );
}
