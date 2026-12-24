import { cn } from "cn";
import { getLocale, getTranslations } from "next-intl/server";
import { currentAdmission } from "@/features/admission/admissions";
import {
  type CheckedProgram,
  facultyPrograms,
} from "@/features/admission/programs";
import { examWords } from "@/features/catalog/exam-words";
import { examOf } from "@/features/catalog/exams";
import { facultyOf } from "@/features/catalog/faculties";
import { officialYears } from "@/features/variants/variants";
import { getFacts } from "@/i18n/facts";
import { Link } from "@/i18n/navigation";

const action = "-my-1 py-1 text-data underline-offset-3 hover:underline";

export async function NeighbourLinks({
  program,
  className,
}: {
  program: CheckedProgram;
  className: string;
}) {
  const [t, facts, words] = await Promise.all([
    getTranslations("Program"),
    getFacts(),
    examWords(program.exam, await getLocale()),
  ]);
  const { faculty } = program;
  const { short } = facultyOf(faculty);
  const exam = examOf(program.exam);
  const { wishes } = currentAdmission(faculty);
  const papers = exam.about && officialYears(exam.id);
  const wishesHref = `/${faculty}#wishes`;

  return (
    <div className={cn("space-y-3 text-[15px]", className)}>
      {wishes?.max && (
        <p>
          {t("wishes", { max: facts.word(wishes.max), count: wishes.max })}{" "}
          <Link href={wishesHref} className={action}>
            {t("wishesLink")}
          </Link>
        </p>
      )}
      <p className="flex flex-col gap-2 lg:flex-row lg:gap-6">
        {wishes && !wishes.max && (
          <Link href={wishesHref} className={action}>
            {t("wishesHow")}
          </Link>
        )}
        {papers && (
          <Link exam={exam.path} href="/about#archive" className={action}>
            {t("archive", {
              ...words,
              first: String(papers.first),
              last: String(papers.last),
            })}
          </Link>
        )}
        <Link href={`/${faculty}#${exam.segment}`} className={action}>
          {t("allPrograms", { short, count: facultyPrograms(faculty).length })}
        </Link>
      </p>
    </div>
  );
}
