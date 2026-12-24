import { useLocale, useTranslations } from "next-intl";
import { TopicIcon } from "@/features/catalog/topic-icon";
import { toneStyle } from "@/features/catalog/topic-look";
import { topicLook, topicName } from "@/features/catalog/topics";
import { methodsOf, theoriesOf } from "@/features/theory/theory";
import { Link } from "@/i18n/navigation";

export function TopicList({ examId }: { examId: string }) {
  const t = useTranslations("Theory");
  const locale = useLocale();
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {theoriesOf(examId).map(({ topic, sections }) => {
        const look = topicLook(topic);
        return (
          <li key={topic}>
            <Link
              href={`/theory/${topic}`}
              style={toneStyle(look.tone)}
              className="flex h-full items-center gap-4 rounded-3xl bg-(--tint) p-4.5"
            >
              <TopicIcon {...look} size="lg" />
              <span className="flex min-w-0 flex-col gap-1">
                <span className="font-semibold text-[17px] leading-[1.3]">
                  {topicName(topic, locale)}
                </span>
                <span className="text-muted-foreground text-sm">
                  {t("counts", {
                    sections: sections.length,
                    methods: methodsOf(examId, topic).length,
                  })}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
