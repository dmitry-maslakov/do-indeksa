"use client";

import { useOffline } from "next/offline";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { PageTitle } from "@/components/page-title";
import { Button, buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { recordError } from "@/lib/analytics-browser";
import { secondMs } from "@/lib/dates";
import { reportError } from "@/lib/sentry-browser";

const reload = () => location.reload();

function isJustReloaded() {
  const [load] = performance.getEntriesByType("navigation");
  const isReload = (load as PerformanceNavigationTiming)?.type === "reload";
  return isReload && performance.now() < 10 * secondMs;
}

export default function ErrorPage({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const t = useTranslations("Errors");
  const meta = useTranslations("Metadata");
  const notFound = useTranslations("NotFound");
  const isOffline = useOffline();
  const isCodeLost = error.name === "ChunkLoadError";
  useEffect(() => {
    reportError(error);
    recordError("route_error", error.digest);
  }, [error]);
  useEffect(() => {
    if (!isCodeLost || isOffline || isJustReloaded()) return;
    const timer = setTimeout(reload, secondMs);
    return () => clearTimeout(timer);
  }, [isCodeLost, isOffline]);
  return (
    <main className="flex flex-col items-center gap-5 px-4 pt-16 pb-6 text-center md:pt-24">
      <title>{`${t("title")} · ${meta("title")}`}</title>
      <PageTitle>{t("title")}</PageTitle>
      <p className="max-w-md text-subtle">{t("text")}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button variant="lime" onClick={isCodeLost ? reload : retry}>
          {t("retry")}
        </Button>
        <Link href="/" className={buttonVariants({ variant: "ghost" })}>
          {notFound("home")}
        </Link>
      </div>
    </main>
  );
}
