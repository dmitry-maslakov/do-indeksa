"use client";

import { cn } from "cn";
import { PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Fragment, type ReactNode } from "react";
import { groupsOf } from "@/features/catalog/answer/boxes";
import { startOf } from "./box-edits";
import { BoxShell, LayoutBox } from "./box-shell";
import type { FieldProps } from "./field-frame";
import { comma, glyph } from "./math-box";
import { TrayButton } from "./symbol-tray";
import { useBoxLayout } from "./use-box-layout";

interface SlotsFieldProps extends FieldProps {
  kind: "values" | "point" | "points" | "sequence";
}

const unit = "flex max-w-full flex-wrap items-center gap-1";

function Numbered({ at, children }: { at?: number; children: ReactNode }) {
  if (at === undefined) return children;
  return (
    <span className="relative inline-flex max-w-full">
      {children}
      <span
        aria-hidden
        className="absolute inset-x-0 -bottom-4 text-center text-subtle text-xs leading-4 tabular-nums"
      >
        {at}
      </span>
    </span>
  );
}

const boxLabel = {
  values: "value",
  point: "coordinate",
  points: "coordinate",
  sequence: "position",
} as const;

const hintOf = {
  values: "hintValues",
  point: "hintPoint",
  points: "hintPoint",
  sequence: "hintSequence",
} as const;

export function SlotsField({ kind, ...field }: SlotsFieldProps) {
  const t = useTranslations("Field");
  const layout = useBoxLayout(kind, field);
  const { shown, readOnly, grows, add, none } = layout;
  const rows = groupsOf(shown);
  const tupled = kind === "point" || kind === "points";
  const addLabel = t(kind === "values" ? "addValue" : "addPoint");

  return (
    <BoxShell
      field={field}
      layout={layout}
      hint={t(hintOf[kind])}
      tray={
        <>
          {grows && (
            <TrayButton onPress={() => add()}>
              <PlusIcon aria-hidden className="size-3.5" />
              {addLabel}
            </TrayButton>
          )}
          {kind === "values" && (
            <TrayButton onPress={none}>{t("noSolutionShort")}</TrayButton>
          )}
        </>
      }
    >
      {rows.map((cells, group) => (
        <span
          key={startOf(shown, group)}
          className={cn(unit, kind === "sequence" && "pb-4")}
        >
          {group > 0 && <span className={comma}>,</span>}
          {tupled && <span className={glyph}>(</span>}
          {cells.map((text, column) => {
            const index = startOf(shown, group) + column;
            return (
              <Fragment key={index}>
                {column > 0 && <span className={comma}>,</span>}
                <Numbered at={kind === "sequence" ? column + 1 : undefined}>
                  <LayoutBox
                    field={field}
                    layout={layout}
                    index={index}
                    value={text}
                    label={t(boxLabel[kind], {
                      number: (kind === "values" ? index : column) + 1,
                    })}
                  />
                </Numbered>
              </Fragment>
            );
          })}
          {tupled && <span className={glyph}>)</span>}
        </span>
      ))}
      {grows && !readOnly && shown.kind !== "none" && (
        <TrayButton round label={addLabel} onPress={() => add()}>
          <PlusIcon aria-hidden className="size-4" />
        </TrayButton>
      )}
    </BoxShell>
  );
}
