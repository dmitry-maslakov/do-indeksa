"use client";

import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { MathfieldElement } from "mathlive";
import { useTranslations } from "next-intl";
import type { PointerEvent, ReactNode, RefObject } from "react";
import { toast } from "sonner";
import { preloadItalic } from "@/components/math-fonts";
import { MathHtml } from "@/components/math-html";
import type { PartOutcome } from "@/db/columns";
import type { Reason } from "@/features/catalog/answer/boxes";
import type { PartLabel } from "@/features/catalog/answer/parts";
import { StatusIcon } from "@/features/progress/status-icon";
import { useErrorText } from "@/lib/use-error-text";
import type { InputStats } from "../input-stats";
import { focusBox } from "./box-keys";
import { loadMathlive } from "./use-math-box";

type Variant = "exam" | "solve";

export type FieldState = Exclude<PartOutcome, "dontKnow"> | "shown";

export interface FieldProps {
  id: string;
  label: string;
  labelledBy?: string;
  part: PartLabel;
  variant: Variant;
  state: FieldState;
  locked: boolean;
  fill?: string;
  defaultValue: string;
  value: string;
  placeholder?: string;
  invalid?: number;
  reason?: Reason;
  active: RefObject<MathfieldElement | null>;
  stats: RefObject<InputStats>;
  onEdit: (latex: string) => void;
}

const frame = cva("flex items-center transition-colors", {
  variants: {
    variant: {
      exam: "min-h-13 rounded-xl border-[1.5px] bg-card px-3.5 focus-within:ring-2 focus-within:ring-foreground/10",
      solve:
        "min-h-14 rounded-xl border-2 bg-card focus-within:ring-2 focus-within:ring-foreground/10",
    },
    state: {
      empty: "border-input",
      right: "border-success bg-success-tint",
      wrong: "border-error bg-error-tint",
      unreadable: "border-overtime bg-overtime-tint",
      shown: "border-data-soft bg-data-tint",
    },
    wrap: { true: "flex-wrap gap-x-1.5 gap-y-1.5 py-2", false: "" },
  },
  compoundVariants: [
    {
      state: ["empty", "wrong", "unreadable"],
      class: "focus-within:border-foreground",
    },
  ],
});

const inline = "[&_p]:inline";

const affix = cva(
  "flex items-center gap-2 overflow-hidden whitespace-nowrap font-math italic",
  {
    variants: {
      variant: { exam: "text-lg", solve: "text-xl" },
      shown: { true: "text-data", false: "text-muted-foreground" },
    },
  },
);

const letterOf = ({ part, variant }: Pick<FieldProps, "part" | "variant">) =>
  variant === "solve" && !part.caption && part.letter;

interface AffixProps extends Pick<FieldProps, "id" | "part" | "variant"> {
  shown: boolean;
  wrap: boolean;
}

function Prefix({ id, part, variant, shown, wrap }: AffixProps) {
  const letter = letterOf({ part, variant });
  if (!letter && !part.prefix) return null;
  return (
    <span
      id={`${id}-prefix`}
      className={cn(
        affix({ variant, shown }),
        wrap ? "max-w-full" : "max-w-1/2",
        variant === "solve" ? !wrap && "pl-4" : "pr-2",
      )}
    >
      {letter && (
        <b className="font-sans font-semibold text-foreground text-sm not-italic">
          {letter}
        </b>
      )}
      {part.prefix && (
        <MathHtml as="span" html={part.prefix} className={inline} />
      )}
    </span>
  );
}

function Suffix({ id, part, variant, shown, wrap }: AffixProps) {
  if (!part.suffix) return null;
  return (
    <span
      id={`${id}-suffix`}
      className={cn(
        affix({ variant, shown }),
        "max-w-1/3",
        variant === "solve" ? ["pl-1", !wrap && "pr-4"] : "pl-2",
      )}
    >
      <MathHtml as="span" html={part.suffix} className={inline} />
    </span>
  );
}

function Mark({ state, wrap }: { state: FieldState; wrap: boolean }) {
  if (state === "right" || state === "wrong")
    return (
      <span className={cn("ml-auto flex", !wrap && "pr-4")}>
        <StatusIcon
          status={state === "right" ? "solved" : "wrong"}
          className="size-5"
        />
      </span>
    );
  return null;
}

function emptyBox(frame: HTMLElement) {
  const boxes = [
    ...frame.querySelectorAll<MathfieldElement>("math-field:not([read-only])"),
  ];
  return boxes.find((box) => box.value === "") ?? boxes.at(-1);
}

function holdTouch(event: PointerEvent<HTMLDivElement>) {
  if (event.pointerType !== "mouse") event.stopPropagation();
}

function focusEmpty(event: PointerEvent<HTMLDivElement>) {
  if ((event.target as Element).closest("math-field, button")) return;
  const target = emptyBox(event.currentTarget);
  if (!target) return;
  event.preventDefault();
  focusBox(target);
}

function focusPressed(
  event: PointerEvent<HTMLDivElement>,
  onLoadFailed: () => void,
) {
  const element = event.target as Element;
  if (element.closest("button")) return;
  const tapped = element.closest<MathfieldElement>("math-field");
  const target = tapped ?? emptyBox(event.currentTarget);
  if (!target) return;
  if (!customElements.get("math-field")) {
    loadMathlive().then(() => focusBox(target), onLoadFailed);
    return;
  }
  if (event.pointerType === "mouse" || target.readOnly) return;
  focusBox(target);
  const offset = tapped?.getOffsetFromPoint(event.clientX, event.clientY) ?? -1;
  if (offset >= 0) target.position = offset;
}

const reasonKeys = {
  fraction: "problemFraction",
  bracket: "problemBracket",
  end: "problemEnd",
  coordinate: "problemCoordinate",
  decimal: "problemDecimal",
  expression: "problemExpression",
  item: "problemItem",
} as const satisfies Record<Reason, string>;

function Reading({ reason }: { reason: Reason }) {
  const t = useTranslations("Field");
  return (
    <p role="alert" className="-mt-0.5 text-overtime-text text-sm">
      {t(reasonKeys[reason])}
    </p>
  );
}

interface FrameProps
  extends Pick<FieldProps, "id" | "part" | "variant" | "state" | "reason"> {
  wrap?: boolean;
  children: ReactNode;
}

export function Frame({
  id,
  part,
  variant,
  state,
  reason,
  wrap = false,
  children,
}: FrameProps) {
  const errorText = useErrorText();
  if (part.prefix || part.suffix) preloadItalic();
  const shown = state === "shown";
  const bare = !letterOf({ part, variant }) && !part.prefix;
  const solve = variant === "solve";
  return (
    <>
      <div
        data-field={part.kind ?? "value"}
        onPointerDownCapture={holdTouch}
        onPointerDown={focusEmpty}
        onPointerUp={(event) =>
          focusPressed(event, () =>
            toast.error(errorText(), { id: "math-field" }),
          )
        }
        className={cn(
          frame({
            variant,
            state: solve ? state : "empty",
            wrap,
          }),
          solve && (wrap ? "px-4" : bare && "pl-4"),
        )}
      >
        <Prefix
          id={id}
          part={part}
          variant={variant}
          shown={shown}
          wrap={wrap}
        />
        {children}
        <Suffix
          id={id}
          part={part}
          variant={variant}
          shown={shown}
          wrap={wrap}
        />
        <Mark state={state} wrap={wrap} />
      </div>
      {reason && <Reading reason={reason} />}
    </>
  );
}
