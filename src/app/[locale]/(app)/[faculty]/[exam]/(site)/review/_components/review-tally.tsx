import { cn } from "cn";
import { useTranslations } from "next-intl";
import type { Tally } from "@/features/tests/review";
import { usePoints } from "@/lib/use-points";

export function ReviewTally({ tally }: { tally: Tally[] }) {
  const t = useTranslations("Review");
  const points = usePoints();

  return (
    <ul className="flex flex-wrap gap-x-6 gap-y-1.5 text-[15px] tabular-nums">
      {tally.map((group) => (
        <li key={group.segment}>
          <span className="text-muted-foreground">
            {group.count} {t("status", { segment: group.segment })}
          </span>{" "}
          <span
            className={cn(
              "font-semibold",
              group.points < 0 && "text-error-text",
            )}
          >
            {points(group.points, { signDisplay: "exceptZero" })}
          </span>
        </li>
      ))}
    </ul>
  );
}
