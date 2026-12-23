"use client";

import type { ReactNode } from "react";
import { type FieldProps, Frame } from "./field-frame";
import { MathBox, NoSolution, slot } from "./math-box";
import { SymbolTray } from "./symbol-tray";
import type { BoxLayout } from "./use-box-layout";

interface BoxProps {
  field: FieldProps;
  layout: BoxLayout;
}

interface BoxShellProps extends BoxProps {
  hint?: string;
  tray: ReactNode;
  children: ReactNode;
}

export function BoxShell({
  field,
  layout: { root, shown, readOnly, clear },
  hint,
  tray,
  children,
}: BoxShellProps) {
  return (
    <>
      <Frame {...field} wrap>
        <fieldset
          ref={root}
          aria-label={field.label}
          aria-labelledby={field.labelledBy}
          className="contents"
        >
          {shown.kind === "none" && (
            <NoSolution locked={readOnly} onClear={clear} />
          )}
          {children}
        </fieldset>
      </Frame>
      <SymbolTray
        symbols={field.part.symbols}
        active={field.active}
        locked={readOnly}
        hint={hint}
      >
        {tray}
      </SymbolTray>
    </>
  );
}

interface LayoutBoxProps extends BoxProps {
  index: number;
  value: string;
  label: string;
}

export function LayoutBox({
  field,
  layout: { kind, readOnly, keysAt, edit },
  index,
  value,
  label,
}: LayoutBoxProps) {
  return (
    <MathBox
      id={index === 0 ? field.id : undefined}
      active={field.active}
      value={value}
      label={label}
      keyboard={kind}
      symbols={field.part.symbols}
      keys={keysAt(index)}
      locked={readOnly}
      invalid={field.invalid === index}
      className={slot({ shown: field.state === "shown" })}
      stats={field.stats}
      onEdit={(latex) => edit(index, latex)}
    />
  );
}
