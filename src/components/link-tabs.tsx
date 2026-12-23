"use client";

import { cva } from "class-variance-authority";
import type { Ref } from "react";
import { Link } from "@/i18n/navigation";
import { type BrowserEvents, queueEvent } from "@/lib/analytics-browser";

const list = cva("flex", {
  variants: {
    variant: {
      fill: "flex-wrap gap-1 rounded-xl bg-untouched p-1",
      pill: "-mx-4 gap-2 overflow-x-auto px-4 scrollbar-none md:mx-0 md:flex-wrap md:px-0",
    },
  },
});

const tab = cva("font-medium transition-colors", {
  variants: {
    variant: {
      fill: "flex min-h-8 flex-1 items-center justify-center rounded-md text-center text-sm data-[active=true]:bg-card data-[active=true]:shadow-raised data-[active=false]:text-muted-foreground data-[active=false]:hover:text-foreground",
      pill: "flex h-9 shrink-0 items-center rounded-full bg-muted px-4 text-muted-foreground text-sm data-[active=true]:bg-data-tint data-[active=true]:font-bold data-[active=true]:text-data",
    },
  },
});

interface LinkTabsProps {
  items: {
    href?: string;
    onSelect?: () => void;
    label: string;
    active: boolean;
    intent?: string;
    value?: string;
  }[];
  label: string;
  variant: "fill" | "pill";
  scroll?: boolean;
  control?: BrowserEvents["control_used"]["control"];
  ref?: Ref<HTMLElement>;
}

export function LinkTabs({
  items,
  label,
  variant,
  scroll = false,
  control,
  ref,
}: LinkTabsProps) {
  return (
    <nav ref={ref} aria-label={label} className={list({ variant })}>
      {items.map((item) =>
        item.href ? (
          <Link
            key={item.label}
            href={item.href}
            data-intent={item.intent}
            scroll={scroll}
            data-active={item.active}
            aria-current={item.active ? "page" : undefined}
            className={tab({ variant })}
            onClick={() => {
              if (control)
                queueEvent("control_used", { control, value: item.value });
            }}
          >
            {item.label}
          </Link>
        ) : (
          <button
            key={item.label}
            type="button"
            data-intent={item.intent}
            data-active={item.active}
            aria-busy={item.active}
            className={tab({ variant })}
            onClick={item.onSelect}
          >
            {item.label}
          </button>
        ),
      )}
    </nav>
  );
}
