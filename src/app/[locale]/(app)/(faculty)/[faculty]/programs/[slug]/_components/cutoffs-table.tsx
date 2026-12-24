import { cn } from "cn";
import { getTranslations } from "next-intl/server";
import {
  currentAdmission,
  maxPoints,
  type ResultYear,
} from "@/features/admission/admissions";
import type { CheckedProgram } from "@/features/admission/programs";
import { facultyOf } from "@/features/catalog/faculties";
import { getFacts } from "@/i18n/facts";
import { Link } from "@/i18n/navigation";
import { CutoffNotes } from "./cutoff-notes";
import { PairFigures, PairHeads } from "./pair-columns";

const head =
  "border-b pb-2 text-right align-bottom font-medium text-muted-foreground text-xs";
const cell = "border-b py-2.5 text-right font-medium text-base";

export async function CutoffsTable({
  program,
  results,
}: {
  program: CheckedProgram;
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
            max: String(maxPoints(current)),
            link: (chunks) => (
              <Link
                href={`/${program.faculty}#scoring`}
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
            <PairHeads className={head} />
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
              <PairFigures
                pair={cutoff}
                kind="score"
                short={short}
                className={cell}
              />
            </tr>
          ))}
        </tbody>
      </table>
      <CutoffNotes program={program} results={results} />
    </div>
  );
}
