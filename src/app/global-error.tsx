"use client";

import { useEffect } from "react";
import { PageTitle } from "@/components/page-title";
import { Button } from "@/components/ui/button";
import { routing } from "@/i18n/routing";
import { recordError } from "@/lib/analytics-browser";
import { reportError } from "@/lib/sentry-browser";
import "./globals.css";

export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    reportError(error);
    recordError("global_error", error.digest);
  }, [error]);
  return (
    <html lang={routing.defaultLocale}>
      <body>
        <main className="flex min-h-dvh flex-col items-center justify-center gap-5 px-4 text-center">
          <title>{process.env.ERROR_TITLE}</title>
          <PageTitle>{process.env.ERROR_TITLE}</PageTitle>
          <p className="max-w-md text-subtle">{process.env.ERROR_TEXT}</p>
          <Button variant="lime" onClick={retry}>
            {process.env.ERROR_RETRY}
          </Button>
        </main>
      </body>
    </html>
  );
}
