import type { Method } from "content-collections";
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { methodsOf } from "@/features/theory/theory";
import { InlineMarkdown } from "@/features/theory/theory-markdown";
import { Link } from "@/i18n/navigation";

interface MethodNavProps {
  examId: string;
  method: Method;
}

export function MethodNav({ examId, method }: MethodNavProps) {
  const t = useTranslations("Theory");
  const methods = methodsOf(examId, method.topic);
  const index = methods.indexOf(method);
  const prev = methods[index - 1];
  const next = methods[index + 1];
  const href = (slug: string) => `/theory/${method.topic}/methods/${slug}`;

  return (
    <nav
      aria-label={t("methods")}
      className="flex justify-between gap-4 border-t pt-5.5 text-[15px] text-muted-foreground"
    >
      {prev && (
        <Link
          href={href(prev.slug)}
          className="flex items-center gap-2 hover:text-foreground"
        >
          <ArrowLeftIcon aria-hidden="true" className="size-4 shrink-0" />
          <InlineMarkdown source={prev.name} />
        </Link>
      )}
      {next && (
        <Link
          href={href(next.slug)}
          className="ml-auto flex items-center gap-2 text-right hover:text-foreground"
        >
          <InlineMarkdown source={next.name} />
          <ArrowRightIcon aria-hidden="true" className="size-4 shrink-0" />
        </Link>
      )}
    </nav>
  );
}
