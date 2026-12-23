"use client";

import { attemptAsync } from "es-toolkit";
import { CheckIcon, Share2Icon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { examHref, getPathname, useExamPath } from "@/i18n/navigation";
import { queueEvent, shareSource } from "@/lib/analytics-browser";
import { secondMs } from "@/lib/dates";
import { useErrorText } from "@/lib/use-error-text";

const harmless = ["AbortError", "InvalidStateError"];
const shareTags = { utm_source: shareSource, utm_medium: "variant" };

interface ShareButtonProps {
  title: string;
  variantId: string;
  href: string;
  className?: string;
}

export function ShareButton({
  title,
  variantId,
  href,
  className,
}: ShareButtonProps) {
  const t = useTranslations("Share");
  const locale = useLocale();
  const exam = useExamPath();
  const [copied, setCopied] = useState(false);
  const errorText = useErrorText();

  async function share() {
    const data = {
      title,
      url:
        location.origin +
        getPathname({
          href: { pathname: examHref(exam, href), query: shareTags },
          locale,
        }),
    };
    const native =
      matchMedia("(pointer: coarse)").matches && navigator.canShare?.(data);
    const [error] = await attemptAsync<void, Error>(async () =>
      native ? navigator.share(data) : navigator.clipboard.writeText(data.url),
    );
    queueEvent("result_shared", {
      variant_id: variantId,
      method: native ? "native" : "clipboard",
      ok: !error,
    });
    if (error && !harmless.includes(error.name)) toast.error(errorText());
    if (native || error) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 2 * secondMs);
  }

  return (
    <Button variant="ghost" className={className} onClick={share}>
      {copied ? <CheckIcon /> : <Share2Icon />}
      {copied ? t("copied") : t("share")}
    </Button>
  );
}
