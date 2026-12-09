import type { Program } from "content-collections";
import { getFormatter, getTranslations } from "next-intl/server";
import { examCode, examRecord } from "@/features/catalog/exams";
import { otherExams } from "./programs";

export async function OtherExams({ program }: { program: Program }) {
  const exams = otherExams(program);
  if (exams.length === 0) return null;
  const [t, format] = await Promise.all([
    getTranslations("Faculty"),
    getFormatter(),
  ]);

  return (
    <span className="block font-normal text-[13px] text-muted-foreground">
      {t("otherExams", {
        exam: examCode(examRecord(program.exam)),
        exams: format.list(exams, { type: "disjunction" }),
      })}
    </span>
  );
}
