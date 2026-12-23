"use client";

import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { type BrowserEvents, intentOf } from "@/lib/analytics-browser";
import { useExposure } from "@/lib/use-exposure";

interface SuggestionLinkProps {
  href: string;
  recommendation?: BrowserEvents["recommendation_made"];
  className: string;
  children: ReactNode;
}

export function SuggestionLink({
  href,
  recommendation,
  className,
  children,
}: SuggestionLinkProps) {
  const seen = useExposure("recommendation_made", recommendation);

  return (
    <Link
      ref={seen}
      href={href}
      data-intent={intentOf({ via: "picker", placement: "home_hero" })}
      className={className}
    >
      {children}
    </Link>
  );
}
