import { range } from "es-toolkit";
import type { MathfieldElement } from "mathlive";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  type BoxKind,
  boxesOf,
  groupsOf,
  isFilled,
  type Layout,
  layoutOf,
  noSolution,
  sentOf,
} from "@/features/catalog/answer/boxes";
import {
  type Bracket,
  blankLayout,
  grown,
  isOpening,
  locate,
  pastedLayout,
  shrunk,
  splitAtComma,
  trimComma,
  withBox,
  withBracket,
} from "./box-edits";
import { type BoxKeys, closing, focusBox, typeInto } from "./box-keys";
import type { FieldProps } from "./field-frame";

export function useBoxLayout(
  kind: BoxKind,
  {
    part: { arity },
    defaultValue,
    fill,
    locked,
    onEdit,
  }: Pick<FieldProps, "part" | "defaultValue" | "fill" | "locked" | "onEdit">,
) {
  const root = useRef<HTMLFieldSetElement>(null);
  const [layout, setLayout] = useState<Layout>(
    () =>
      (defaultValue && layoutOf(kind, defaultValue)) ||
      blankLayout(kind, arity),
  );
  const live = useRef(layout);
  const shown = fill === undefined ? layout : (layoutOf(kind, fill) ?? layout);

  const grows = kind === "values" || kind === "points";
  const emptiable = kind === "values" || kind === "interval";
  const bracketed = kind !== "values" && kind !== "sequence";

  const current = () => live.current;
  const commit = (next: Layout) => {
    live.current = next;
    setLayout(next);
    onEdit(sentOf(next));
  };
  const none = () => commit({ kind: "none" });
  const boxAt = (index: number) =>
    root.current?.querySelectorAll<MathfieldElement>("math-field")[index];
  const go = (index: number, carry?: string) => {
    const target = boxAt(index);
    if (!target) return false;
    focusBox(target);
    if (carry) typeInto(target, carry);
    return true;
  };
  const back = (index: number) => {
    const layout = live.current;
    const { group, index: column } = locate(layout, index);
    go(index - 1);
    const removable =
      kind === "interval" ? group > 0 : kind !== "point" && kind !== "sequence";
    if (removable && column === 0 && !groupsOf(layout)[group]?.some(isFilled))
      flushSync(() => commit(shrunk(layout, group)));
  };
  const next = (index: number, carry?: string) => {
    const { index: column, size } = locate(live.current, index);
    if (carry && closing.has(carry) && column === size - 1) return false;
    if (go(index + 1, carry)) return true;
    if (grows) add(false, carry);
    return grows;
  };
  const clear = () => {
    flushSync(() => commit(blankLayout(kind, arity)));
    go(0);
  };
  const add = (isolated = false, carry?: string) => {
    const now = live.current;
    if (now.kind === "none") return clear();
    const at = boxesOf(now).length;
    flushSync(() => commit(grown(now, arity, isolated)));
    go(at, carry);
  };
  const paste = (text: string) => {
    const next = pastedLayout(kind, text, arity);
    if (!next) return false;
    flushSync(() => commit(next));
    go(boxesOf(next).length - 1);
    return true;
  };
  const edit = (index: number, text: string) => {
    const latex = trimComma(text);
    if (emptiable && latex.trim() === noSolution) none();
    else commit(withBox(live.current, index, latex));
  };
  const enclose = (index: number, bracket: Bracket, again: boolean) => {
    const target = boxAt(index);
    const { group, index: column, size } = locate(live.current, index);
    if (!target || size === 1) return false;
    const text = trimComma(target.value);
    if (isOpening(bracket)) {
      if (column > 0 || text || (again && bracket === "(")) return false;
      commit(withBracket(live.current, group, bracket));
      return true;
    }
    const first = index - column;
    const row = range(first, index + 1).flatMap((at) => boxAt(at) ?? []);
    const typed = row.reduce(
      (next, box, i) => withBox(next, first + i, trimComma(box.value)),
      live.current,
    );
    const split = splitAtComma(typed, index);
    if (split !== typed) {
      const texts = boxesOf(split);
      for (const [i, box] of row.entries()) box.value = texts[first + i] ?? "";
      go(first + size - 1);
    } else if (column === 0 && bracket === ")" && text) {
      target.value = `\\left(${text}\\right)`;
      target.executeCommand("moveToMathfieldEnd");
      edit(index, target.value);
      return true;
    }
    commit(withBracket(split, group, bracket));
    return true;
  };
  const keysAt = (index: number): BoxKeys => ({
    next: (carry) => next(index, carry),
    back: () => back(index),
    step: (direction) => go(index + direction),
    bracket: bracketed ? (...typed) => enclose(index, ...typed) : undefined,
    union: kind === "interval" ? () => add() : undefined,
    none: emptiable ? none : undefined,
    paste,
  });

  return {
    kind,
    root,
    current,
    shown,
    readOnly: locked || fill !== undefined,
    commit,
    grows,
    clear,
    add,
    none,
    edit,
    keysAt,
  };
}

export type BoxLayout = ReturnType<typeof useBoxLayout>;
