"use client";

import { cn } from "cn";
import { useTranslations } from "next-intl";
import { Suspense, use, useRef, useState } from "react";
import { ExamMark } from "@/components/exam-mark";
import { MathHtml } from "@/components/math-html";
import { PersonalBoundary } from "@/components/personal-boundary";
import { paperFacts } from "@/features/catalog/source";
import { TopicIcon } from "@/features/catalog/topic-icon";
import type { TaskStatuses } from "@/features/progress/status";
import { StatusIcon, statusTones } from "@/features/progress/status-icon";
import { Link } from "@/i18n/navigation";
import type { BankCard } from "../feed";
import { rememberCard } from "./opened-card";

function StatusMark({
  id,
  statuses,
}: {
  id: string;
  statuses: Promise<TaskStatuses>;
}) {
  const t = useTranslations("Solve");
  const status = use(statuses).get(id) ?? "new";
  if (status === "new") return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-sm",
        statusTones[status],
      )}
    >
      <StatusIcon status={status} decorative className="size-3" />
      {t("status", { status })}
    </span>
  );
}

function Source({ exam }: Pick<BankCard, "exam">) {
  const t = useTranslations("Bank");
  const solve = useTranslations("Solve");
  if (!exam) return <span>{t("sources", { source: "ours" })}</span>;
  return (
    <ExamMark>
      {t("exam", { ...exam, year: solve("paper", paperFacts(exam)) })}
    </ExamMark>
  );
}

interface TaskCardProps {
  card: BankCard;
  statuses?: Promise<TaskStatuses>;
  intent: string;
}

export function TaskCard({ card, statuses, intent }: TaskCardProps) {
  const t = useTranslations("Bank");
  const [intended, setIntended] = useState(false);
  const link = useRef<HTMLAnchorElement>(null);

  return (
    <article className="relative flex flex-col gap-3 rounded-2xl bg-card px-4 pt-4 pb-4 [contain-intrinsic-size:auto_200px] [content-visibility:auto] lg:bg-muted lg:px-5 lg:pt-4 lg:pb-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-2 font-semibold text-sm">
          <TopicIcon icon={card.topic.icon} tone={card.topic.tone} size="sm" />
          {card.topic.name}
        </span>
        <span className="order-3 flex basis-full flex-wrap items-center gap-x-3 gap-y-1 text-sm text-subtle">
          <Source exam={card.exam} />
          <span>{t("taskLevel", { level: card.level })}</span>
          {statuses && (
            <PersonalBoundary fallback={null}>
              <Suspense>
                <StatusMark id={card.id} statuses={statuses} />
              </Suspense>
            </PersonalBoundary>
          )}
        </span>
      </div>
      <Link
        ref={link}
        href={`/bank/${card.id}`}
        prefetch={intended ? null : false}
        onMouseEnter={() => setIntended(true)}
        onFocus={() => setIntended(true)}
        onNavigate={() => link.current && rememberCard(link.current)}
        data-intent={intent}
        className="text-base leading-relaxed outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-ring lg:text-lg"
      >
        <MathHtml html={card.statement} />
      </Link>
    </article>
  );
}
