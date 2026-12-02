"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { answeredCount } from "@/features/tests/state";
import { queueEvent } from "@/lib/analytics-browser";
import { dayMs } from "@/lib/dates";
import type { LocalTest } from "./test-store";

interface LeftDialogProps {
  test: LocalTest;
  tasks: number;
  onContinue: () => void;
  onRestart: () => void;
}

const tags = {
  b: (chunks: ReactNode) => <b className="text-foreground">{chunks}</b>,
};

export function LeftDialog({
  test,
  tasks,
  onContinue,
  onRestart,
}: LeftDialogProps) {
  const t = useTranslations("Exam");
  const [now] = useState(Date.now);
  const resumeButton = useRef<HTMLButtonElement>(null);
  const days = Math.max(1, Math.floor((now - test.startedAt) / dayMs));
  const choose = (value: "continue" | "restart", then: () => void) => () => {
    queueEvent("control_used", { control: "left_test_dialog", value });
    then();
  };

  return (
    <AlertDialog open>
      <AlertDialogContent initialFocus={resumeButton}>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("leftTitle", { days })}</AlertDialogTitle>
          <AlertDialogDescription>
            {t.rich("leftText", {
              done: answeredCount(test),
              total: tasks,
              ...tags,
            })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction
            variant="ghost"
            onClick={choose("restart", onRestart)}
          >
            {t("restart")}
          </AlertDialogAction>
          <AlertDialogAction
            ref={resumeButton}
            variant="lime"
            onClick={choose("continue", onContinue)}
          >
            {t("resume")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
