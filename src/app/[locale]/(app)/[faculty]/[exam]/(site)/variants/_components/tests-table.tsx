import { cn } from "cn";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { PointsUnit } from "@/features/catalog/penalty";
import { chipOf } from "@/features/tests/segment-tone";
import { tableGrid } from "./exam-row";

const legend = ["done", "partial", "error"] as const;

const penaltyLegend = ["done", "error", "dontKnow", "none"] as const;

export interface TestsTableProps {
  first: "year" | "test" | "attempt";
  penalized: boolean;
  unit: PointsUnit;
  children: ReactNode;
}

export function TestsTable({
  first,
  penalized,
  unit,
  children,
}: TestsTableProps) {
  const t = useTranslations("Variants");
  const review = useTranslations("Review");

  return (
    <>
      <div className="overflow-hidden rounded-xl border bg-card">
        <div
          aria-hidden
          className={cn(
            "grid h-10 items-center border-b text-subtle text-xs max-md:hidden",
            tableGrid,
          )}
        >
          <span>{t(first)}</span>
          <span>{t("cells")}</span>
          <span className="text-right">{t("points", { unit })}</span>
        </div>
        <ul>{children}</ul>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-subtle text-xs">
        {(penalized ? penaltyLegend : legend).map((segment) => (
          <span key={segment} className="inline-flex items-center gap-2">
            <i
              className={cn("size-3 rounded-xs", chipOf(segment, penalized))}
            />
            {review("status", { segment })}
          </span>
        ))}
      </div>
    </>
  );
}
