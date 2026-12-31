import { cn } from "cn";
import { RotateCcwIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ExamMark } from "@/components/exam-mark";
import type { QueueRow } from "@/features/bank/queue/queue";
import { paperFacts } from "@/features/catalog/source";
import { statusTones } from "@/features/progress/status-icon";
import { type RowState, resultOf } from "./queue-mark";

function Part({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center not-first:before:mr-1.5 not-first:before:content-['·']",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function QueueMeta({
  task,
  state,
}: {
  task: QueueRow;
  state: RowState;
}) {
  const t = useTranslations("Solve");
  const bank = useTranslations("Bank");
  const status = resultOf(task, state);
  const result = status === "opened" ? undefined : status;

  return (
    <span className="mt-0.5 flex min-h-4 min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap text-subtle text-xs leading-4">
      {result && (
        <Part className={statusTones[result]}>
          {t("status", { status: result })}
        </Part>
      )}
      {task.before && !task.repeat && !result && (
        <Part className={statusTones[task.before]}>
          {t("before", { status: task.before })}
        </Part>
      )}
      {task.repeat && !result && (
        <Part className="gap-0.5 text-progress-text">
          <RotateCcwIcon aria-hidden className="size-3 stroke-[2.4]" />
          {t("repeat")}
        </Part>
      )}
      {task.exam && (
        <Part>
          <ExamMark>
            {t("exam", {
              ...task.exam,
              year: t("paper", paperFacts(task.exam)),
            })}
          </ExamMark>
        </Part>
      )}
      {(state !== "past" || !result) && (
        <Part>{bank("taskLevel", { level: task.level })}</Part>
      )}
    </span>
  );
}
