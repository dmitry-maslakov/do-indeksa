import { noop } from "es-toolkit";
import type { MathfieldElement } from "mathlive";
import { type RefObject, useEffect, useEffectEvent } from "react";
import type { Kind } from "@/features/catalog/answer/kinds";
import type { AnswerSymbol } from "@/features/catalog/answer/symbols";
import { countInput, focused, type InputStats, shown } from "../input-stats";
import { trimComma } from "./box-edits";
import { attachKeys, type BoxKeys } from "./box-keys";
import { keyboardFor } from "./keyboards";

const keyboardGap = 16;

const decimalComma =
  "[data-atom-id]:not([class]) > .ML__cmr:only-child:not([data-atom-id])";

let setup: Promise<unknown> | undefined;
let selected = "";
let decimalStyle: CSSStyleSheet | undefined;

function greyDecimalComma(box: MathfieldElement) {
  const root = box.shadowRoot;
  if (!root) return;
  if (!decimalStyle) {
    decimalStyle = new CSSStyleSheet();
    decimalStyle.replaceSync(`${decimalComma} { color: var(--subtle); }`);
  }
  if (!root.adoptedStyleSheets.includes(decimalStyle))
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, decimalStyle];
}

function publishKeyboardHeight() {
  const keyboard = window.mathVirtualKeyboard;
  const height = keyboard.visible ? keyboard.boundingRect.height : 0;
  document.documentElement.style.setProperty(
    "--keyboard-height",
    `${height}px`,
  );
}

function revealAboveKeyboard() {
  const keyboard = window.mathVirtualKeyboard;
  const active = document.activeElement;
  if (!keyboard?.visible || active?.localName !== "math-field") return;
  const bar = document.querySelector<HTMLElement>("[data-phone-bar]");
  const coverTop =
    window.innerHeight -
    keyboard.boundingRect.height -
    (bar?.offsetHeight ?? 0);
  const overlap =
    active.getBoundingClientRect().bottom + keyboardGap - coverTop;
  if (overlap > 0) window.scrollBy({ top: overlap, behavior: "smooth" });
}

function submitForm(el: HTMLElement) {
  const form = el.closest("form");
  const button = form?.querySelector<HTMLButtonElement>("button[type=submit]");
  if (form && button && !button.disabled) form.requestSubmit(button);
}

export function loadMathlive() {
  setup ??= import("mathlive")
    .then(({ MathfieldElement }) => {
      MathfieldElement.soundsDirectory = null;
      MathfieldElement.decimalSeparator = ",";
      for (const event of ["virtual-keyboard-toggle", "geometrychange"])
        window.mathVirtualKeyboard.addEventListener(event, () => {
          publishKeyboardHeight();
          requestAnimationFrame(revealAboveKeyboard);
        });
    })
    .catch((error) => {
      setup = undefined;
      throw error;
    });
  return setup;
}

function whenReady(el: MathfieldElement, run: () => void) {
  if (customElements.get("math-field")) run();
  else
    customElements.whenDefined("math-field").then(() => {
      if (el.isConnected) run();
    });
}

function selectKeyboard(kind: Kind, next: string, symbols: AnswerSymbol[]) {
  const keyboard = window.mathVirtualKeyboard;
  const id = `${kind}/${next}/${symbols.join()}`;
  if (!keyboard || selected === id) return;
  selected = id;
  keyboard.layouts = keyboardFor(kind, next, symbols);
}

interface MathBoxOptions {
  active: RefObject<MathfieldElement | null>;
  value: string;
  keyboard: Kind;
  symbols: AnswerSymbol[];
  next: string;
  keys?: BoxKeys;
  stats: RefObject<InputStats>;
  onEdit: (latex: string) => void;
}

export function useMathBox(
  field: RefObject<MathfieldElement | null>,
  {
    active,
    value,
    keyboard,
    symbols,
    next,
    keys,
    stats,
    onEdit,
  }: MathBoxOptions,
) {
  const boxed = Boolean(keys);
  const edited = useEffectEvent((latex: string) => onEdit(latex));
  const keysNow = useEffectEvent(() => keys);
  const choose = useEffectEvent(() => selectKeyboard(keyboard, next, symbols));

  useEffect(() => {
    const el = field.current;
    if (!el) return;
    loadMathlive().catch(noop);
    shown(stats.current);
    let closing = false;
    const sync = (event: Event) => {
      countInput(stats.current, event as InputEvent);
      if (el.mode === "text") stats.current.text_mode = true;
      if ((event as InputEvent).inputType !== "insertLineBreak")
        return edited(el.value);
      submitForm(el);
      const vk = window.mathVirtualKeyboard;
      if (vk?.visible) {
        closing = true;
        vk.hide();
        closing = false;
        el.blur();
      }
    };
    const reveal = () => {
      active.current = el;
      choose();
      focused(stats.current);
      requestAnimationFrame(revealAboveKeyboard);
    };
    const toggled = () => {
      if (!closing && el.hasFocus() && !window.mathVirtualKeyboard.visible)
        stats.current.vk_toggles += 1;
    };
    const skipIndexKey = (event: KeyboardEvent) => {
      if (
        event.key !== "_" ||
        el.getValue(el.selection, "latex") !== "\\placeholder{}"
      )
        return;
      event.preventDefault();
      event.stopPropagation();
    };
    const confirmLatex = () => {
      if (el.mode !== "latex") return;
      el.mode = "math";
      edited(el.value);
    };
    const listening = new AbortController();
    const { signal } = listening;
    el.addEventListener("input", sync, { signal });
    el.addEventListener("focus", reveal, { signal });
    el.addEventListener("pointerdown", () => choose(), {
      capture: true,
      signal,
    });
    el.addEventListener("blur", confirmLatex, { signal });
    whenReady(el, () => {
      window.mathVirtualKeyboard.addEventListener(
        "virtual-keyboard-toggle",
        toggled,
        { signal },
      );
      el.smartSuperscript = false;
      el.popoverPolicy = "off";
      if (boxed) greyDecimalComma(el);
      el.addEventListener("keydown", skipIndexKey, { capture: true, signal });
      attachKeys(el, keysNow, signal);
    });
    return () => {
      listening.abort();
      if (document.activeElement?.localName !== "math-field")
        window.mathVirtualKeyboard?.hide();
    };
  }, [field, active, stats, boxed]);

  useEffect(() => {
    const el = field.current;
    if (!el) return;
    whenReady(el, () => {
      if (trimComma(el.value) !== trimComma(value)) el.value = value;
    });
  }, [field, value]);
}
