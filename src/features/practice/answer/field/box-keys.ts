import type { MathfieldElement } from "mathlive";
import { noSolution } from "@/features/catalog/answer/boxes";
import { type Bracket, isOpening, pastedComma } from "./box-edits";

export interface BoxKeys {
  next: (carry?: string) => boolean;
  back: () => void;
  step: (direction: 1 | -1) => boolean;
  bracket?: (bracket: Bracket, again: boolean) => boolean;
  union?: () => void;
  none?: () => void;
  paste?: (text: string) => boolean;
}

const digit = /^\d$/;
const modifiers = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock"]);
const brackets = new Map<string, Bracket>([
  ["(", "("],
  ["[", "["],
  [")", ")"],
  ["]", "]"],
  ["\\left(\\right?", "("],
  ["\\left\\lbrack\\right?", "["],
]);
const separators = new Set(["", ";", ",", "{,}", "U", "∪"]);
export const closing = new Set([")", "]"]);

const sinkOf = (box: MathfieldElement) =>
  box.shadowRoot?.querySelector<HTMLElement>(".ML__keyboard-sink");

export function focusBox(box: MathfieldElement) {
  const sink = sinkOf(box);
  if (sink) sink.focus();
  else box.focus();
  box.executeCommand?.("moveToMathfieldEnd");
}

export function typeInto(box: MathfieldElement, key: string) {
  if (key.length > 1) {
    box.insert(key);
    return;
  }
  const sink = sinkOf(box);
  if (
    sink?.dispatchEvent(new KeyboardEvent("keydown", { key, cancelable: true }))
  )
    sink.dispatchEvent(
      new InputEvent("input", { data: key, inputType: "insertText" }),
    );
}

export function attachKeys(
  box: MathfieldElement,
  current: () => BoxKeys | undefined,
  signal: AbortSignal,
) {
  let comma = false;
  let busy = false;
  let opened = false;
  const previousIsDigit = () =>
    digit.test(box.getValue(box.position - 1, box.position, "latex"));
  const separate = (carry: string) => {
    comma = false;
    busy = true;
    box.executeCommand("deleteBackward");
    busy = false;
    const moved = current()?.next(
      separators.has(carry.trim()) ? undefined : carry,
    );
    if (!moved && closing.has(carry))
      queueMicrotask(() => typeInto(box, carry));
  };
  const pasted = (text: string) => {
    if (current()?.paste?.(text)) return true;
    const latex = pastedComma(text);
    if (latex === text) return false;
    box.insert(latex, { format: "latex" });
    return true;
  };

  box.addEventListener(
    "keydown",
    (event) => {
      const { key } = event;
      const keys = current();
      if (!keys) return;
      const claim = () => {
        event.preventDefault();
        event.stopPropagation();
      };
      if (event.altKey && (key === "[" || key === "]")) {
        claim();
        typeInto(box, key);
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (comma && key.length === 1 && !digit.test(key)) {
        claim();
        separate(key);
        return;
      }
      if (key.length > 1 && !modifiers.has(key)) comma = false;
      if (keys.union && (key === "U" || key === "∪")) {
        claim();
        keys.union();
      }
    },
    { capture: true, signal },
  );

  box.addEventListener(
    "beforeinput",
    (event) => {
      const keys = current();
      if (busy || !keys) return;
      const again = opened;
      opened = false;
      if (event.inputType === "deleteContentBackward") {
        comma = false;
        if (box.value === "") {
          event.preventDefault();
          keys.back();
        }
        return;
      }
      if (event.inputType !== "insertText") return;
      const data = event.data ?? "";
      const bracket = brackets.get(data);
      const act =
        (data === "\\cup" && keys.union) || (data === noSolution && keys.none);
      if (act) {
        event.preventDefault();
        act();
        return;
      }
      if (comma) {
        if (digit.test(data)) comma = false;
        else {
          event.preventDefault();
          separate(bracket ?? data);
        }
      } else if (bracket) {
        if (!keys.bracket?.(bracket, again)) return;
        event.preventDefault();
        opened = isOpening(bracket);
      } else if (data === ";" || data === ",") {
        event.preventDefault();
        keys.next();
      } else if (data === "{,}") {
        if (previousIsDigit()) comma = true;
        else {
          event.preventDefault();
          keys.next();
        }
      }
    },
    { signal },
  );

  box.addEventListener(
    "paste",
    (event) => {
      const text = event.clipboardData?.getData("text/plain");
      if (!text || box.readOnly || !pasted(text)) return;
      event.preventDefault();
      event.stopPropagation();
    },
    { capture: true, signal },
  );

  box.addEventListener(
    "move-out",
    (event) => {
      const { direction } = (event as CustomEvent<{ direction: string }>)
        .detail;
      if (direction !== "forward" && direction !== "backward") return;
      if (current()?.step(direction === "forward" ? 1 : -1))
        event.preventDefault();
    },
    { signal },
  );
}
