import type { AboutExam } from "@/features/catalog/exams";
import { AboutHead } from "./about-head";
import type { Years } from "./about-section";
import { ArchiveSection } from "./archive-section";
import { ExemptionSection } from "./exemption-section";
import { ProgramsSection } from "./programs-section";
import { TopicsSection } from "./topics-section";

export function AboutView({ exam, years }: { exam: AboutExam; years?: Years }) {
  return (
    <main className="mx-auto box-content max-w-read px-4 pt-4 pb-6 md:px-10 md:pt-6 md:pb-8 [&_:is(a,summary)]:focus-visible:outline-none [&_:is(a,summary)]:focus-visible:ring-2 [&_:is(a,summary)]:focus-visible:ring-ring">
      <AboutHead exam={exam} />
      <TopicsSection exam={exam} years={years} />
      <ArchiveSection exam={exam} years={years} />
      <ExemptionSection exam={exam} />
      <ProgramsSection examId={exam.id} />
    </main>
  );
}
