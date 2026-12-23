import { getFormatter, getTranslations } from "next-intl/server";
import { ExternalLink } from "@/components/external-link";
import {
  currentAdmission,
  missingStatistics,
  type ResultYear,
  ruleGroups,
} from "@/features/admission/admissions";
import { getBound } from "@/features/admission/figure";
import type { CheckedProgram } from "@/features/admission/programs";
import { mutedSourceLink } from "@/features/admission/source-line";
import { facultyOf } from "@/features/catalog/faculties";
import { getFacts } from "@/i18n/facts";
import { SourceYears, sourceNotes } from "./source-years";

interface CutoffNotesProps {
  program: CheckedProgram;
  results: ResultYear[];
}

async function Rules({ program, results }: CutoffNotesProps) {
  const [t, facts, format, bound] = await Promise.all([
    getTranslations("Program"),
    getFacts(),
    getFormatter(),
    getBound(),
  ]);
  const current = currentAdmission(program.faculty).year;
  const groups = ruleGroups(program.faculty).filter((g) =>
    results.some(({ year }) => g.years.includes(year)),
  );

  return (
    <div className="space-y-1.5">
      {groups.map(({ value, years: span }) => {
        const present = span.includes(current);
        const unit = present ? "yes" : "no";
        const from = Math.min(...span);
        const to = Math.max(...span);
        const rule = {
          tense: present ? "present" : "past",
          single: from === to ? "yes" : "no",
          from: facts.schoolYear(from),
          to: facts.schoolYear(to),
          budget: bound(value.budget, unit),
          self: bound(value.self, unit),
          exam:
            value.examMin === undefined ? "none" : format.number(value.examMin),
        };
        return (
          <p key={from}>
            {value.inKonkurs ? t("rules", rule) : t("rulesElsewhere", rule)}
          </p>
        );
      })}
    </div>
  );
}

async function Gaps({ program, results }: CutoffNotesProps) {
  const t = await getTranslations("Program");
  const { short } = facultyOf(program.faculty);
  const gaps = results.filter(
    ({ cutoff }) => cutoff.budget === null || cutoff.self === null,
  );

  return gaps.map(({ year, cutoff: { missing } }) => (
    <p key={year}>
      {missing
        ? `— ${t("missingNote", { year: String(year), missing })}`
        : t("dashNote", { short, year: String(year) })}
    </p>
  ));
}

async function Sources({ program, results }: CutoffNotesProps) {
  const [t, facts] = await Promise.all([
    getTranslations("Program"),
    getFacts(),
  ]);
  const { short, links, cutoffs } = facultyOf(program.faculty);
  const source = cutoffs?.source ?? "none";
  const table = cutoffs && links[cutoffs.table];
  const missing = missingStatistics(program.faculty, program.checked);

  return (
    <>
      {missing && (
        <p>
          {t("statisticsMissing", {
            table: table?.title ?? "none",
            year: String(missing),
            short,
            date: facts.date(program.checked),
          })}
        </p>
      )}
      <SourceYears
        years={results.toReversed().map(({ year, statistics }) => ({
          key: year,
          text: String(year),
          label: t("statisticsLabel", { source, short, year: String(year) }),
          url: statistics,
        }))}
        intro={(list) =>
          t.rich("statisticsSources", {
            source,
            short,
            list,
            table: () =>
              table && (
                <ExternalLink href={table.url} className={mutedSourceLink}>
                  {table.title}
                </ExternalLink>
              ),
          })
        }
      />
    </>
  );
}

export function CutoffNotes(props: CutoffNotesProps) {
  const { cutoffs } = facultyOf(props.program.faculty);

  return (
    <div className={sourceNotes}>
      {cutoffs && <p>{cutoffs.note}</p>}
      <Gaps {...props} />
      <Rules {...props} />
      <Sources {...props} />
    </div>
  );
}
