import { useTranslations } from "next-intl";
import { dontKnow } from "@/features/catalog/answer/choice";
import type { Costs, PointsUnit } from "@/features/catalog/penalty";
import { usePoints } from "@/lib/use-points";
import { type OptionLook, optionKey } from "./option-row";

export interface Stakes extends Costs {
  points: number;
  unit: PointsUnit;
}

export function DontKnowBody({
  many,
  unit,
  look,
}: {
  many: boolean;
  unit: PointsUnit;
  look: OptionLook;
}) {
  const t = useTranslations("Choice");
  return (
    <>
      <span className={optionKey({ size: "lg", many, look })}>{dontKnow}</span>
      <span className="min-w-0 flex-1 text-muted-foreground">
        {t("dontKnow")}
      </span>
      <span className="text-[13px] text-subtle">{t("noPoints", { unit })}</span>
    </>
  );
}

export function StakesLine({ id, stakes }: { id: string; stakes: Stakes }) {
  const t = useTranslations("Choice");
  const points = usePoints();
  return (
    <p id={id} className="text-[13px] text-subtle">
      {t("stakes", {
        right: points(stakes.points),
        wrong: points(-stakes.wrong),
        blank: points(-stakes.blank),
      })}
    </p>
  );
}
