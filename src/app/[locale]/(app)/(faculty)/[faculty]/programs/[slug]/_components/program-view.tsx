import { programHistory, resultYears } from "@/features/admission/admissions";
import type { CheckedProgram } from "@/features/admission/programs";
import { AdmissionBand } from "./admission-band";
import { NeighboursBand } from "./neighbours-band";
import { OfficialBand } from "./official-band";
import { PlanBand } from "./plan-band";
import { ProgramHero } from "./program-hero";
import { SimilarBand } from "./similar-band";

export function ProgramView({ program }: { program: CheckedProgram }) {
  const history = programHistory(program.faculty, program.slug);
  const results = resultYears(history);

  return (
    <main className="mx-auto box-content max-w-read text-pretty px-4 pt-4 pb-6 md:px-10 md:pt-6 md:pb-8">
      <ProgramHero program={program} results={results.length > 0} />
      <PlanBand program={program} />
      <AdmissionBand program={program} history={history} results={results} />
      <SimilarBand program={program} />
      <NeighboursBand program={program} />
      <OfficialBand program={program} />
    </main>
  );
}
