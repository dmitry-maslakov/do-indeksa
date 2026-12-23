import { cn } from "cn";
import { compact } from "es-toolkit";
import { getTranslations } from "next-intl/server";
import { ExternalLink } from "@/components/external-link";
import { currentAdmission } from "@/features/admission/admissions";
import type { CheckedProgram } from "@/features/admission/programs";
import { facultyOf } from "@/features/catalog/faculties";
import { getFacts } from "@/i18n/facts";
import { Band } from "./band";

export async function OfficialBand({ program }: { program: CheckedProgram }) {
  const [t, tf, facts] = await Promise.all([
    getTranslations("Program"),
    getTranslations("Faculty"),
    getFacts(),
  ]);
  const { short, links } = facultyOf(program.faculty);
  const { year, konkurs } = currentAdmission(program.faculty);
  const list = compact([
    { title: t("page"), url: program.links.page },
    program.links.planPdf && {
      title: t("planPdf"),
      url: program.links.planPdf,
    },
    {
      title: tf("konkursLink", {
        year: facts.schoolYear(year),
        pdf: konkurs.toLowerCase().endsWith(".pdf") ? "yes" : "no",
      }),
      url: konkurs,
    },
    links.statistics,
    links.application,
  ]);

  return (
    <Band id="official" title={t("officialTitle", { short })}>
      <ul className="mb-3">
        {list.map((link, i) => (
          <li key={link.url}>
            <ExternalLink
              href={link.url}
              className={cn(
                "block min-h-11 border-b py-2.5 text-[15px] text-data underline-offset-3 hover:underline",
                i === 0 && "border-t",
              )}
            >
              {link.title}
            </ExternalLink>
          </li>
        ))}
      </ul>
    </Band>
  );
}
