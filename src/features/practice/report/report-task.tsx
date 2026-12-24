"use client";

import { FlagIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useAction } from "next-safe-action/hooks";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { maxReportLength, reportKinds } from "@/db/columns";
import { useExamPath } from "@/i18n/navigation";
import { queueEvent } from "@/lib/analytics-browser";
import { type ActionError, useErrorText } from "@/lib/use-error-text";
import { reportTask } from "../actions";

export function ReportTask({ taskId }: { taskId: string }) {
  const t = useTranslations("Report");
  const exam = useExamPath();
  const [error, setError] = useState<ActionError>();
  const { execute, isPending, hasSucceeded, hasErrored } = useAction(
    reportTask,
    { onError: ({ error }) => setError(error) },
  );
  const errorText = useErrorText();
  const id = useRef<string>(undefined);

  return (
    <details
      onToggle={(event) =>
        event.currentTarget.open &&
        queueEvent("control_used", { control: "report_form" })
      }
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm text-subtle [&::-webkit-details-marker]:hidden">
        <FlagIcon className="size-4" />
        {t("open")}
      </summary>
      {hasSucceeded ? (
        <p role="status" className="mt-3 text-sm text-success-text">
          {t("thanks")}
        </p>
      ) : (
        <form
          onChange={() => {
            id.current = undefined;
          }}
          onSubmit={(event) => {
            event.preventDefault();
            id.current = id.current ?? crypto.randomUUID();
            const report = new FormData(event.currentTarget);
            report.set("id", id.current);
            execute(report);
          }}
          className="mt-3 flex flex-col gap-3"
        >
          <input type="hidden" name="taskId" value={taskId} />
          <input type="hidden" name="exam" value={exam} />
          <NativeSelect name="kind" aria-label={t("kind")} className="w-full">
            {reportKinds.map((kind) => (
              <NativeSelectOption key={kind} value={kind}>
                {t(kind)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Textarea
            name="message"
            maxLength={maxReportLength}
            aria-label={t("message")}
            placeholder={t("message")}
          />
          {hasErrored && (
            <p role="alert" className="text-sm text-error-text">
              {errorText(error)}
            </p>
          )}
          <Button
            type="submit"
            variant="lime"
            disabled={isPending}
            className="self-start"
          >
            {t("send")}
          </Button>
        </form>
      )}
    </details>
  );
}
