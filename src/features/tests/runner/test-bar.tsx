"use client";

import { cn } from "cn";
import { ChevronLeftIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { isAnswered, type TestTiming } from "@/features/tests/state";
import type { VariantTask } from "@/features/variants/variants";
import { Link } from "@/i18n/navigation";
import { FinishDialog } from "./finish-dialog";
import type { LocalTest } from "./test-store";
import { TimeUp, useClock } from "./test-timer";

interface TestBarProps {
  title: string;
  test: LocalTest;
  timing: TestTiming;
  tasks: VariantTask[];
  pending: boolean;
  onGo: (index: number) => void;
  onSkip: (blanks: number[]) => void;
  onFinish: () => void;
}

const fitting = 10;

function centered(button: HTMLButtonElement | null) {
  if (!button) return;
  const strip = button.parentElement;
  strip?.scrollTo({
    left: button.offsetLeft - (strip.clientWidth - button.offsetWidth) / 2,
  });
}

export function TestTitle({ title }: { title: string }) {
  const t = useTranslations("Solve");

  return (
    <>
      <Link
        href="/variants"
        aria-label={t("back")}
        className="flex size-11 shrink-0 items-center justify-center rounded-xl hover:bg-muted"
      >
        <ChevronLeftIcon className="size-6" />
      </Link>
      <span className="min-w-0 flex-1 truncate font-semibold">{title}</span>
    </>
  );
}

export function TestBar({
  title,
  test,
  timing,
  tasks,
  pending,
  onGo,
  onSkip,
  onFinish,
}: TestBarProps) {
  const t = useTranslations("Exam");
  const { over, text } = useClock(timing);
  const long = tasks.length > fitting;

  return (
    <div className="md:hidden">
      <div className="-mx-2 flex min-h-14 flex-wrap items-center gap-2 py-1">
        <TestTitle title={title} />
        <span
          role="timer"
          className={cn(
            "font-semibold tabular-nums",
            over && "text-overtime-text",
          )}
        >
          {text}
        </span>
        <FinishDialog
          test={test}
          timing={timing}
          tasks={tasks}
          pending={pending}
          onSkip={onSkip}
          onFinish={onFinish}
          trigger={
            <Button
              variant="ghost"
              size="sm"
              className="mr-2 ml-auto h-8.5 rounded-full px-3"
            />
          }
        >
          {t("finishShort")}
        </FinishDialog>
      </div>
      <nav
        aria-label={t("tasks")}
        className={cn(
          "flex pt-1",
          long
            ? "relative gap-1.5 overflow-x-auto pb-0.5 scrollbar-none"
            : "gap-1",
        )}
      >
        {tasks.map((task, i) => {
          const answered = isAnswered(test.answers[i] ?? []);
          return (
            <button
              key={task.taskId}
              ref={long && i === test.current ? centered : undefined}
              type="button"
              onClick={() => onGo(i)}
              aria-current={i === test.current ? "step" : undefined}
              aria-label={t("taskState", {
                state: answered ? "done" : "open",
                number: task.number,
              })}
              className={cn(
                "flex h-10 flex-col items-center justify-center gap-0.75 rounded-lg bg-muted text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-foreground focus-visible:-outline-offset-4 aria-[current]:bg-card aria-[current]:font-bold aria-[current]:text-foreground aria-[current]:ring-[1.5px] aria-[current]:ring-foreground aria-[current]:ring-inset",
                long ? "w-9 shrink-0" : "w-8",
                answered ? "font-semibold" : "text-subtle",
              )}
            >
              {task.number}
              <span
                className={cn("size-1 rounded-full", answered && "bg-current")}
              />
            </button>
          );
        })}
      </nav>
      {over && <TimeUp className="pt-3" />}
    </div>
  );
}
