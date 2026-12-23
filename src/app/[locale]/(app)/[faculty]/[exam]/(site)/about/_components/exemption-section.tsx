import { getTranslations } from "next-intl/server";
import { MathHtml } from "@/components/math-html";
import { SourceLine } from "@/features/admission/source-line";
import type { AboutExam } from "@/features/catalog/exams";
import { renderMarkdown } from "@/lib/markdown";
import { AboutSection, quietLink } from "./about-section";

export async function ExemptionSection({ exam }: { exam: AboutExam }) {
  const t = await getTranslations("ExamAbout");
  const { exemption } = exam.about;
  if (!exemption) return null;

  return (
    <AboutSection id="oslobadjanje" title={t("exemptionTitle")}>
      <MathHtml
        html={await renderMarkdown(exemption.text, exam.id)}
        className="leading-normal [&_p+p]:mt-3"
      />
      <SourceLine
        faculty={exam.faculty}
        refs={exemption.sources}
        linkClassName={quietLink}
        className="mt-3"
      />
    </AboutSection>
  );
}
