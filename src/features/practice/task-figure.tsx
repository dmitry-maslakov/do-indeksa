"use client";

import { ShapesIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { MathHtml } from "@/components/math-html";
import { queueEvent } from "@/lib/analytics-browser";

export function TaskFigure({ taskId, html }: { taskId: string; html: string }) {
  const t = useTranslations("Solve");
  const [open, setOpen] = useState(false);
  const toggle = () => {
    if (!open)
      queueEvent("control_used", { control: "task_figure", value: taskId });
    setOpen(!open);
  };

  return (
    <div className="mt-4 flex flex-col items-start">
      <button
        type="button"
        aria-expanded={open}
        onClick={toggle}
        className="flex h-10 items-center gap-2 rounded-full bg-muted px-4 font-medium text-sm outline-none transition-colors hover:bg-untouched focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ShapesIcon aria-hidden className="size-4 text-muted-foreground" />
        {open ? t("hideFigure") : t("showFigure")}
      </button>
      {open && <MathHtml html={html} className="text-task md:text-task-lg" />}
    </div>
  );
}
