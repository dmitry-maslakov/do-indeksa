import { cn } from "cn";
import { useLocale, useTranslations } from "next-intl";
import { ProgressBar } from "@/components/progress-bar";
import { TopicIcon } from "@/features/catalog/topic-icon";
import { topicLook, topicName } from "@/features/catalog/topics";
import { stateBar, statePill } from "@/features/progress/state-look";
import { delayed, sampleTopics, stateAt } from "./sample";

export function TopicMapSample({ sample }: { sample: string }) {
  const t = useTranslations("Home");
  const locale = useLocale();

  return (
    <div
      aria-hidden
      className="absolute top-0 left-0 h-105 w-full overflow-hidden rounded-3xl bg-muted px-4 pt-4 mask-b-from-64% lg:h-125 lg:w-110 lg:px-6 lg:pt-5"
    >
      <span className="mb-1 block font-semibold text-base leading-6.5 lg:text-lg">
        {t("topicMap")}
      </span>
      {sampleTopics(sample).map((topic, i) => {
        const { state, fill } = stateAt(i);
        return (
          <span
            key={topic}
            style={delayed(i * 0.15)}
            className="flex items-center gap-3 border-b py-2.5 text-sm lg:gap-3.5 lg:py-3 lg:text-[15px] lg:leading-5"
          >
            <TopicIcon {...topicLook(topic)} size="md" />
            <span className="min-w-0 flex-1 truncate">
              {topicName(topic, locale)}
            </span>
            <ProgressBar
              value={fill}
              tone={stateBar[state]}
              className={cn(
                "h-2 w-11 shrink-0 lg:w-16",
                fill > 0 &&
                  "*:min-w-2 *:animate-sample-fill motion-reduce:*:animate-none",
              )}
            />
            <span className="flex w-22 shrink-0 justify-end lg:w-24">
              <span
                className={cn(
                  "animate-sample-pop whitespace-nowrap rounded-full px-2.5 py-1 font-semibold text-xs motion-reduce:animate-none lg:px-3",
                  statePill[state],
                  state === "notStarted" && "bg-card",
                )}
              >
                {t(`state.${state}`)}
              </span>
            </span>
          </span>
        );
      })}
    </div>
  );
}
