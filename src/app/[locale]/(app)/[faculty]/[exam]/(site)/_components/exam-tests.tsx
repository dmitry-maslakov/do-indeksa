import { cn } from "cn";
import { useTranslations } from "next-intl";
import { examCode, examOf } from "@/features/catalog/exams";
import { isMainPaper } from "@/features/catalog/source";
import { variantsOf } from "@/features/variants/variants";
import { Link } from "@/i18n/navigation";
import { intentOf } from "@/lib/analytics-browser";

const shown = 8;

export function ExamTests({ examId }: { examId: string }) {
  const t = useTranslations("Home");
  const { official, curated } = variantsOf(examId);
  const kind = official.length > 0 ? "official" : "curated";
  const tests = kind === "official" ? official.filter(isMainPaper) : curated;
  const exam = examOf(examId);

  return (
    <section className="rounded-xl border bg-card px-5 py-6">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="font-semibold text-lg tracking-tight">
          {t("exams", { kind })}
        </h2>
        <div className="flex items-center gap-3 md:gap-4">
          {exam.about && (
            <Link
              href="/about"
              className="whitespace-nowrap font-medium text-subtle text-xs hover:text-foreground"
            >
              {t("aboutExam", { exam: examCode(exam) })}
            </Link>
          )}
          <Link
            href="/variants"
            className="whitespace-nowrap font-semibold text-data text-xs"
          >
            {t("allExams", { kind })}
          </Link>
        </div>
      </div>
      <div className="mt-5 flex gap-2 overflow-x-auto scrollbar-none empty:hidden">
        {tests.slice(0, shown).map((v, i) => (
          <Link
            key={v.id}
            href={`/variants/${v.id}`}
            data-intent={intentOf({ via: "exam_years" })}
            className={cn(
              "flex h-9 flex-1 items-center justify-center whitespace-nowrap rounded-md bg-muted font-semibold text-xs",
              v.kind === "official" ? "min-w-17" : "min-w-14",
            )}
          >
            {v.kind === "official"
              ? v.year
              : t("testNumber", { number: i + 1 })}
          </Link>
        ))}
      </div>
    </section>
  );
}
