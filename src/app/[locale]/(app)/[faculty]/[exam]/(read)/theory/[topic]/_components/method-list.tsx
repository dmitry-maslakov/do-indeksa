import type { Method } from "content-collections";
import { useTranslations } from "next-intl";
import { InlineMarkdown } from "@/features/theory/theory-markdown";
import { Link } from "@/i18n/navigation";

export function MethodList({ methods }: { methods: Method[] }) {
  const t = useTranslations("Theory");
  return (
    <ul className="flex flex-col gap-2">
      {methods.map((m) => (
        <li key={m.slug}>
          <Link
            href={`/theory/${m.topic}/methods/${m.slug}`}
            className="flex flex-col gap-1 rounded-2xl bg-muted p-3.5 hover:bg-untouched"
          >
            <span className="font-semibold">
              <InlineMarkdown source={m.name} />
            </span>
            <span className="text-muted-foreground text-sm">
              {t.rich("whenShort", {
                hint: () => <InlineMarkdown source={m.when} />,
              })}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
