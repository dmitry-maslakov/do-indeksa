"use client";

import { cn } from "cn";
import { SearchIcon } from "lucide-react";
import { debounce } from "nuqs";
import { type ComponentProps, Suspense } from "react";
import { Input } from "@/components/ui/input";
import { maxQueryLength } from "@/features/bank/params";
import { useBankFilters } from "./use-bank-filters";

type FilterSearchProps = Omit<
  ComponentProps<typeof Input>,
  "name" | "type" | "value" | "defaultValue" | "onChange"
>;

const field =
  "h-10 bg-card pl-10 font-medium placeholder:font-normal [&::-webkit-search-cancel-button]:hidden";

function UrlSearch(props: FilterSearchProps) {
  const [{ q }, setFilters] = useBankFilters();

  return (
    <Input
      {...props}
      type="search"
      name="q"
      value={q ?? ""}
      maxLength={maxQueryLength}
      enterKeyHint="search"
      className={field}
      onChange={(e) => {
        const { value } = e.currentTarget;
        const query = value.trim();
        const shown = new URLSearchParams(location.search).get("q") ?? "";
        setFilters(
          { q: query ? value : null },
          {
            history: query === shown ? "replace" : "push",
            limitUrlUpdates: debounce(300),
          },
        );
      }}
    />
  );
}

export function FilterSearch({ className, ...props }: FilterSearchProps) {
  return (
    <div className={cn("relative", className)}>
      <SearchIcon
        aria-hidden="true"
        className="pointer-events-none absolute top-3 left-3 z-10 size-4 text-subtle"
      />
      <Suspense
        fallback={
          <Input
            {...props}
            type="search"
            name="q"
            maxLength={maxQueryLength}
            className={field}
          />
        }
      >
        <UrlSearch {...props} />
      </Suspense>
    </div>
  );
}
