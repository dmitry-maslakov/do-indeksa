"use client";

import { isEqual, uniq } from "es-toolkit";
import { useLocale, useTranslations } from "next-intl";
import { useAction } from "next-safe-action/hooks";
import { Suspense, use, useState } from "react";
import { toast } from "sonner";
import { PersonalBoundary } from "@/components/personal-boundary";
import { Button } from "@/components/ui/button";
import { TopicGlyph } from "@/features/catalog/topic-icon";
import type { TopicLook } from "@/features/catalog/topic-look";
import { composeVariant } from "@/features/variants/actions";
import { useExamPath } from "@/i18n/navigation";
import {
  type BrowserEvents,
  intentOf,
  navigationStarted,
  queueEvent,
} from "@/lib/analytics-browser";
import { useErrorText } from "@/lib/use-error-text";

type Preset = BrowserEvents["variant_compose_started"]["preset"];

interface ComposeCardProps {
  size: number;
  topics: { id: string; name: string; look: TopicLook }[];
  weak: Promise<string[]>;
}

const quick =
  "rounded-sm font-medium text-data focus-visible:outline-2 focus-visible:outline-ring aria-pressed:cursor-default aria-pressed:text-subtle";

export function ComposeCard({ size, topics, weak }: ComposeCardProps) {
  const t = useTranslations("Compose");
  const locale = useLocale();
  const exam = useExamPath();
  const errorText = useErrorText();
  const { execute, isPending } = useAction(composeVariant, {
    onError: ({ error }) => toast.error(errorText(error)),
  });
  const all = topics.map((topic) => topic.id);
  const [chosen, setChosen] = useState(all);
  const [preset, setPreset] = useState<Preset>("all");
  const [count, setCount] = useState(size);
  const counts = uniq([Math.ceil(size / 2), size]);
  const choose = (ids: string[], next: Preset) => {
    setChosen(ids);
    setPreset(next);
  };
  const flip = (id: string) =>
    choose(
      chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id],
      "custom",
    );
  const only = (ids: string[]) => isEqual([...chosen].sort(), [...ids].sort());

  function start() {
    const everything = chosen.length === all.length;
    const mode = everything ? "exam" : "topics";
    queueEvent("variant_compose_started", {
      mode,
      preset,
      topics: everything ? undefined : chosen,
      size: count,
    });
    navigationStarted("push");
    execute({
      locale,
      exam,
      mode,
      topics: everything ? [] : chosen,
      count,
    });
  }

  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card px-5 py-6">
      <h2 className="font-semibold text-lg tracking-tight">{t("title")}</h2>
      <p className="-mt-2 text-subtle text-xs">{t("hint")}</p>
      <div className="grid grid-cols-5 gap-2">
        {topics.map((topic) => (
          <button
            key={topic.id}
            type="button"
            aria-pressed={chosen.includes(topic.id)}
            aria-label={topic.name}
            title={topic.name}
            onClick={() => flip(topic.id)}
            className="flex h-10 items-center justify-center rounded-lg bg-muted font-bold text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-data-tint aria-pressed:text-data [&_svg]:size-4"
          >
            <TopicGlyph icon={topic.look.icon} size="sm" />
          </button>
        ))}
      </div>
      <div className="flex gap-4 text-sm">
        <PersonalBoundary fallback={null}>
          <Suspense>
            <WeakButton
              weak={weak}
              only={only}
              onPick={(ids) => choose(ids, "weak")}
            />
          </Suspense>
        </PersonalBoundary>
        <button
          type="button"
          aria-pressed={chosen.length === all.length}
          onClick={() => choose(all, "all")}
          className={quick}
        >
          {t("all")}
        </button>
      </div>
      <div className="mt-1 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1 text-sm text-subtle">
          {counts.map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={count === n}
              onClick={() => setCount(n)}
              className="h-9 w-10 rounded-lg font-semibold text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-muted aria-pressed:text-foreground"
            >
              {n}
            </button>
          ))}
          <span className="ml-1">{t("tasks")}</span>
        </div>
        <Button
          variant="lime"
          size="sm"
          className="h-10 disabled:opacity-35"
          disabled={chosen.length === 0 || isPending}
          data-intent={intentOf({ via: "compose" })}
          onClick={start}
        >
          {t("start")}
        </Button>
      </div>
    </section>
  );
}

interface WeakButtonProps {
  weak: Promise<string[]>;
  only: (ids: string[]) => boolean;
  onPick: (ids: string[]) => void;
}

function WeakButton({ weak, only, onPick }: WeakButtonProps) {
  const t = useTranslations("Compose");
  const ids = use(weak);
  if (ids.length === 0) return null;
  return (
    <button
      type="button"
      aria-pressed={only(ids)}
      onClick={() => onPick(ids)}
      className={quick}
    >
      {t("weak")}
    </button>
  );
}
