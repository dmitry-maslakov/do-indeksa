"use client";

import { cn } from "cn";
import { ClockIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactElement, type ReactNode, useRef } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { isDontKnow } from "@/features/catalog/answer/choice";
import { nounCount } from "@/features/catalog/penalty";
import { isAnswered, type TestTiming } from "@/features/tests/state";
import type { VariantTask } from "@/features/variants/variants";
import { controlOf, queueEvent } from "@/lib/analytics-browser";
import { useOpen } from "@/lib/use-open";
import { usePoints } from "@/lib/use-points";
import type { LocalTest } from "./test-store";
import { useClock } from "./test-timer";

interface FinishDialogProps {
  test: LocalTest;
  timing: TestTiming;
  tasks: VariantTask[];
  pending: boolean;
  onSkip: (blanks: number[]) => void;
  onFinish: () => void;
  trigger: ReactElement;
  children: ReactNode;
}

const tags = {
  b: (chunks: ReactNode) => <b className="text-foreground">{chunks}</b>,
};

function lookOf(answers: string[], penalized: boolean) {
  if (!isAnswered(answers))
    return "border-[1.5px] border-input border-dashed bg-card text-subtle";
  return penalized && isDontKnow(answers)
    ? "bg-muted text-muted-foreground"
    : "bg-lime text-foreground";
}

function TimeChip({ timing }: { timing: TestTiming }) {
  const t = useTranslations("Exam");
  const { over, text } = useClock(timing);
  return (
    <span
      className={cn(
        "ml-auto inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[13px] tabular-nums",
        over
          ? "bg-overtime-tint text-overtime-text"
          : "bg-muted text-muted-foreground",
      )}
    >
      <ClockIcon aria-hidden className="size-3.5" />
      <span className="sr-only">{over ? t("overtime") : t("timeLeft")} </span>
      {text}
    </span>
  );
}

export function FinishDialog({
  test,
  timing,
  tasks,
  pending,
  onSkip,
  onFinish,
  trigger,
  children,
}: FinishDialogProps) {
  const t = useTranslations("Exam");
  const points = usePoints();
  const [open, setOpen] = useOpen();
  const finishButton = useRef<HTMLButtonElement>(null);
  const [first] = tasks;
  const costs = first?.costs;
  const blanks = [...tasks.keys()].filter(
    (i) => !isAnswered(test.answers[i] ?? []),
  );

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setOpen(next);
        queueEvent("control_used", {
          control: "finish_dialog",
          value: next ? "opened" : "cancelled",
        });
      }}
    >
      <AlertDialogTrigger render={trigger} disabled={pending}>
        {children}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <div className="flex w-full items-center gap-3">
            <AlertDialogTitle>{t("finishTitle")}</AlertDialogTitle>
            <TimeChip timing={timing} />
          </div>
          <AlertDialogDescription>
            {first?.costs && blanks.length > 0
              ? t.rich("finishBlank", {
                  count: blanks.length,
                  cost: nounCount(first.costs.blank),
                  minus: points(-first.costs.blank),
                  unit: first.unit,
                  ...tags,
                })
              : t.rich("finishAnswered", {
                  done: tasks.length - blanks.length,
                  total: tasks.length,
                  ...tags,
                })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ol
          aria-hidden="true"
          className={cn(
            "grid grid-cols-5 gap-1.5",
            !costs && "md:auto-cols-fr md:grid-flow-col md:grid-cols-none",
          )}
        >
          {tasks.map((task, i) => (
            <li
              key={task.taskId}
              className={cn(
                "flex h-10 items-center justify-center rounded-lg font-semibold text-[15px] tabular-nums md:h-9 md:text-sm",
                lookOf(test.answers[i] ?? [], costs !== undefined),
              )}
            >
              {task.number}
            </li>
          ))}
        </ol>
        {costs && blanks.length > 0 && (
          <button
            type="button"
            disabled={pending}
            data-control={controlOf({
              control: "finish_dialog",
              value: "dont_know",
            })}
            onClick={() => {
              onSkip(blanks);
              finishButton.current?.focus();
            }}
            className="min-h-8 justify-self-start rounded-sm text-left font-semibold text-sm underline decoration-1 underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("markDontKnow", { count: blanks.length })}
          </button>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>
            {t("cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
            ref={finishButton}
            variant="lime"
            disabled={pending}
            onClick={onFinish}
          >
            {t("finish")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
