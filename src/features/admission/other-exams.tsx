import type { Program } from "content-collections";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { examWords } from "@/features/catalog/exam-words";
import { otherExams } from "./programs";

export async function OtherExams({ program }: { program: Program }) {
  const exams = otherExams(program);
  if (exams.length === 0) return null;
  const [t, format, words] = await Promise.all([
    getTranslations("Faculty"),
    getFormatter(),
    examWords(program.exam, await getLocale()),
  ]);

  return (
    <span className="block font-normal text-[13px] text-muted-foreground">
      {t("otherExams", {
        ...words,
        exams: format.list(exams, { type: "disjunction" }),
      })}
    </span>
  );
}
