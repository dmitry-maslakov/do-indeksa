import { useTranslations } from "next-intl";
import { examOf } from "@/features/catalog/exams";
import { TopicIcon } from "@/features/catalog/topic-icon";
import { topicLook } from "@/features/catalog/topics";
import { WeeklyWave } from "@/features/tests/weekly/weekly-wave";
import type { WeeklyVariant } from "@/features/variants/weekly";
import { delayed } from "./topic-map-sample";

interface WeeklySampleProps {
  sample: string;
  weekly?: WeeklyVariant;
}

export function WeeklySample({ sample, weekly }: WeeklySampleProps) {
  const t = useTranslations("Home");
  const { positions } = examOf(sample);

  return (
    <div
      aria-hidden
      className="relative w-75 max-w-full overflow-hidden rounded-3xl bg-lime px-4.5 pt-5 pb-4.5 lg:w-105 lg:p-6 xl:-left-20"
    >
      <WeeklyWave />
      <span className="relative block font-semibold text-lg lg:text-xl">
        {t("weekly")}
      </span>
      {weekly && (
        <span className="relative mt-1 block text-xs">
          {t("weeklyMeta", { ...weekly, days: weekly.daysLeft })}
        </span>
      )}
      <span className="relative my-4 flex max-w-53 flex-wrap gap-2 lg:max-w-55">
        {positions.map(({ number, topic }, i) => (
          <span
            key={number}
            style={delayed(i * 0.12)}
            className="flex animate-sample-in motion-reduce:animate-none"
          >
            <TopicIcon {...topicLook(topic)} size="md" />
          </span>
        ))}
      </span>
    </div>
  );
}
