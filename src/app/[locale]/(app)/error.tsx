"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { PageTitle } from "@/components/page-title";
import { Button, buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { recordError } from "@/lib/analytics-browser";
import { reportError } from "@/lib/sentry-browser";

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
  useEffect(() => {
    reportError(error);
    recordError("route_error", error.digest);
  }, [error]);
  return (
    <main className="flex flex-col items-center gap-5 px-4 pt-16 pb-6 text-center md:pt-24">
      <title>{`${t("title")} · ${meta("title")}`}</title>
      <PageTitle>{t("title")}</PageTitle>
      <p className="max-w-md text-subtle">{t("text")}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button variant="lime" onClick={retry}>
          {t("retry")}
        </Button>
        <Link href="/" className={buttonVariants({ variant: "ghost" })}>
          {notFound("home")}
        </Link>
      </div>
    </main>
  );
}
