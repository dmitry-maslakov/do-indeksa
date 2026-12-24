import { getTranslations } from "next-intl/server";
import {
  currentAdmission,
  latestResults,
  scoringFacts,
} from "@/features/admission/admissions";
import { getBound } from "@/features/admission/figure";
import { SourceLine } from "@/features/admission/source-line";
import { facultyOf } from "@/features/catalog/faculties";
import { getFacts } from "@/i18n/facts";
import { InfoSection } from "./info-section";

export async function ScoringSection({ faculty }: { faculty: string }) {
  const [t, facts, bound] = await Promise.all([
    getTranslations("Faculty"),
    getFacts(),
    getBound(),
  ]);
  const current = currentAdmission(faculty);
  const { year, scoring, thresholds, tieBreak } = current;
  const results = latestResults(faculty);
  const { cutoffs } = facultyOf(faculty);

  return (
    <InfoSection id="scoring" title={t("scoringTitle")}>
      <p>{t("scoringTotal", scoringFacts(current, facts.count))}</p>
      <p>
        {t("thresholds", {
          budget: bound(thresholds.budget),
          self: bound(thresholds.self),
        })}
      </p>
      {tieBreak === "exam" && <p>{t("tieBreak")}</p>}
      {results && (
        <p>{t("cutoffsMeaning", { year: facts.schoolYear(results.year) })}</p>
      )}
      {results && cutoffs && <p>{cutoffs.note}</p>}
      <SourceLine
        faculty={faculty}
        refs={[
          { cycle: year, section: scoring.section },
          ...scoring.sources,
          ...(results && cutoffs ? [{ link: cutoffs.table }] : []),
        ]}
      />
    </InfoSection>
  );
}
