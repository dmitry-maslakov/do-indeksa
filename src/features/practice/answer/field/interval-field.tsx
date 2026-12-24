"use client";

import { cn } from "cn";
import { useTranslations } from "next-intl";
import {
  isInfiniteEnd,
  isRange,
  type Piece,
} from "@/features/catalog/answer/boxes";
import { startOf, withBracket } from "./box-edits";
import { BoxShell, LayoutBox } from "./box-shell";
import type { FieldProps } from "./field-frame";
import { comma, glyph } from "./math-box";
import { TrayButton } from "./symbol-tray";
import { useBoxLayout } from "./use-box-layout";

function Bracket({
  side,
  label,
  square,
  fixed,
  onToggle,
}: {
  side: "open" | "close";
  label: string;
  square: boolean;
  fixed: boolean;
  onToggle: () => void;
}) {
  const text = side === "open" ? (square ? "[" : "(") : square ? "]" : ")";
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={square}
      disabled={fixed}
      tabIndex={-1}
      onPointerDown={(event) => event.preventDefault()}
      onClick={onToggle}
      className={cn(
        glyph,
        "inline-flex h-9 min-w-7 items-center justify-center rounded-lg border-[1.5px] border-transparent px-1 outline-none disabled:cursor-default",
        "enabled:border-subtle/80 enabled:border-dashed enabled:text-foreground enabled:hover:border-subtle enabled:hover:bg-muted",
      )}
    >
      {text}
    </button>
  );
}

export function IntervalField(field: FieldProps) {
  const t = useTranslations("Field");
  const layout = useBoxLayout("interval", field);
  const { current, shown, readOnly, commit, add, none } = layout;
  const pieces = shown.kind === "interval" ? shown.pieces : [];
  const insert = (latex: string) => field.active.current?.insert(latex);

  const piece = (item: Piece, group: number) => {
    const first = startOf(shown, group);
    const box = (
      index: number,
      text: string,
      name: "from" | "to" | "isolated",
    ) => (
      <LayoutBox
        field={field}
        layout={layout}
        index={index}
        value={text}
        label={t(name, { number: group + 1 })}
      />
    );
    if (!isRange(item))
      return (
        <>
          <span className={glyph}>{"{"}</span>
          {box(first, item.point, "isolated")}
          <span className={glyph}>{"}"}</span>
        </>
      );
    return (
      <>
        <Bracket
          side="open"
          label={t("open")}
          square={item.open === "["}
          fixed={readOnly || isInfiniteEnd(item.from)}
          onToggle={() =>
            commit(withBracket(current(), group, item.open === "(" ? "[" : "("))
          }
        />
        {box(first, item.from, "from")}
        <span className={comma}>,</span>
        {box(first + 1, item.to, "to")}
        <Bracket
          side="close"
          label={t("close")}
          square={item.close === "]"}
          fixed={readOnly || isInfiniteEnd(item.to)}
          onToggle={() =>
            commit(
              withBracket(current(), group, item.close === ")" ? "]" : ")"),
            )
          }
        />
      </>
    );
  };

  return (
    <BoxShell
      field={field}
      layout={layout}
      tray={
        <>
          <TrayButton onPress={() => add()}>∪ {t("addPiece")}</TrayButton>
          <TrayButton
            onPress={() => add(true)}
          >{`{a} ${t("addIsolated")}`}</TrayButton>
          <TrayButton math onPress={none}>
            ∅
          </TrayButton>
          <TrayButton math onPress={() => insert("-\\infty")}>
            −∞
          </TrayButton>
          <TrayButton math onPress={() => insert("+\\infty")}>
            +∞
          </TrayButton>
        </>
      }
    >
      {pieces.map((item, group) => (
        <span
          key={startOf(shown, group)}
          className="flex flex-wrap items-center gap-1"
        >
          {group > 0 && <span className={glyph}>∪</span>}
          {piece(item, group)}
        </span>
      ))}
      {!readOnly && shown.kind !== "none" && (
        <TrayButton round label={t("addPiece")} onPress={() => add()}>
          ∪
        </TrayButton>
      )}
    </BoxShell>
  );
}
