import { cn } from "cn";
import { getTranslations } from "next-intl/server";
import {
  currentAdmission,
  type ResultYear,
} from "@/features/admission/admissions";
import { Figure } from "@/features/admission/figure";
import type { Program } from "@/features/admission/programs";
import { facultyOf } from "@/features/catalog/faculties";
import { getFacts } from "@/i18n/facts";
import { Link } from "@/i18n/navigation";
import { CutoffNotes } from "./cutoff-notes";

const head =
  "border-b pb-2 text-right align-bottom font-medium text-muted-foreground text-xs";
const cell = "border-b py-2.5 text-right font-medium text-base";

export async function CutoffsTable({
  program,
  results,
}: {
  program: Program;
  results: ResultYear[];
}) {
  const [t, facts] = await Promise.all([
    getTranslations("Program"),
    getFacts(),
  ]);
  const { short } = facultyOf(program.faculty);
  const current = currentAdmission(program.faculty);

  return (
    <div>
      <h3 className="mb-2 text-balance font-semibold text-base">
        {t("cutoffsTitle")}
      </h3>
      <table className="w-full max-w-72 table-fixed border-collapse tabular-nums">
        <caption className="caption-top pb-2.5 text-left text-[13px] text-muted-foreground">
          {t.rich("cutoffsCaption", {
            max: String(current.scoring.school.max + current.scoring.exam.max),
            link: (chunks) => (
              <Link
                href={`/${program.faculty}#bodovi`}
                className="whitespace-nowrap text-data underline underline-offset-3"
              >
                {chunks}
              </Link>
            ),
          })}
        </caption>
        <colgroup>
          <col />
          <col className="w-18" />
          <col className="w-28" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className={cn(head, "text-left")}>
              {t("colYear")}
            </th>
            <th scope="col" className={head}>
              {t("budget")}
            </th>
            <th scope="col" className={head}>
              {t("self")}
            </th>
          </tr>
        </thead>
        <tbody>
          {results.map(({ year, cutoff }) => (
            <tr key={year}>
              <th
                scope="row"
                className="border-b py-2.5 text-left font-normal text-[15px] text-muted-foreground"
              >
                {t("schoolYear", { year: facts.schoolYear(year) })}
              </th>
              <td className={cell}>
                <Figure
                  value={cutoff.budget}
                  kind="score"
                  short={short}
                  missing={cutoff.missing}
                />
              </td>
              <td className={cell}>
                <Figure
                  value={cutoff.self}
                  kind="score"
                  short={short}
                  missing={cutoff.missing}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <CutoffNotes program={program} results={results} />
    </div>
  );
}
