"use client";

import type { ComponentProps } from "react";
import { LinkTabs } from "@/components/link-tabs";
import { WithSearchParams } from "@/components/with-url";

interface SearchTabsProps
  extends Pick<ComponentProps<typeof LinkTabs>, "label"> {
  param: string;
  items: { value?: string; href: string; label: string }[];
}

export function SearchTabs({ param, items, label }: SearchTabsProps) {
  return (
    <WithSearchParams>
      {(params) => {
        const current =
          params &&
          (items.find((item) => item.value === params.get(param)) ?? items[0]);
        return (
          <LinkTabs
            label={label}
            variant="pill"
            items={items.map((item) => ({ ...item, active: item === current }))}
          />
        );
      }}
    </WithSearchParams>
  );
}
