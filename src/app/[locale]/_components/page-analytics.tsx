"use client";

import { usePathname, useRouter } from "next/navigation";
import { useReportWebVitals } from "next/web-vitals";
import { useEffect, useEffectEvent } from "react";
import { dropTracking, reportVital, viewPage } from "@/lib/analytics-browser";

export function PageAnalytics() {
  const pathname = usePathname();
  useReportWebVitals(reportVital);
  const router = useRouter();
  const view = useEffectEvent((path: string) => {
    viewPage(path);
    const href = dropTracking();
    if (href) router.replace(href, { scroll: false });
  });
  useEffect(() => view(pathname), [pathname]);
  return null;
}
