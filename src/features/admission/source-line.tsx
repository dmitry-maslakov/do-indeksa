import { cn } from "cn";
import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { ExternalLink } from "@/components/external-link";
import type { Ref } from "@/features/catalog/content-rules";
import { facultyOf } from "@/features/catalog/faculties";
import { getFacts } from "@/i18n/facts";
import { resolveRefs } from "./sources";

export const sourceLink =
  "underline decoration-1 decoration-input underline-offset-3 hover:decoration-current";

export const mutedSourceLink = `${sourceLink} hover:text-foreground`;

interface SourceLineProps {
  faculty: string;
  refs: Ref[];
  className?: string;
  linkClassName?: string;
  children?: ReactNode;
}

export async function SourceLine({
  faculty,
  refs,
  className,
  linkClassName = sourceLink,
  children,
}: SourceLineProps) {
  const [t, facts, format] = await Promise.all([
    getTranslations("Facts"),
    getFacts(),
    getFormatter(),
  ]);
  const { short } = facultyOf(faculty);
  const sources = resolveRefs(faculty, refs);
  const konkurs = (year: number) =>
    t("konkurs", { short, year: facts.schoolYear(year) });
  const last = sources.at(-1);
  const stopped =
    last?.kind === "cycle" && !last.section && konkurs(last.year).endsWith(".");
  const mixed = sources.some((source) => source.kind === "cycle");
  const items = sources.map((source, i) =>
    source.kind === "cycle" ? (
      <span key={source.url + source.section}>
        <ExternalLink href={source.url} className={linkClassName}>
          {konkurs(source.year)}
        </ExternalLink>
        {source.section &&
          t("section", {
            section: source.section,
            more: i < sources.length - 1 ? "yes" : "no",
          })}
      </span>
    ) : (
      <span key={source.title}>
        {t.rich("linkTitle", {
          mixed: mixed ? "yes" : "no",
          title: source.title,
          link: (chunks) => (
            <ExternalLink href={source.url} className={linkClassName}>
              {chunks}
            </ExternalLink>
          ),
        })}
      </span>
    ),
  );

  return (
    <p className={cn("text-[13px] text-subtle", className)}>
      {t.rich("sourceLine", {
        short,
        lead: sources[0]?.kind === "link" ? "yes" : "no",
        stop: stopped ? "" : ".",
        list: () => format.list(items),
      })}
      {children && <> {children}</>}
    </p>
  );
}
