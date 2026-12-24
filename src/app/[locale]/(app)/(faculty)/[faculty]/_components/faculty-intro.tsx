import { getTranslations } from "next-intl/server";
import { PageTitle } from "@/components/page-title";
import { facultyPrograms } from "@/features/admission/programs";
import { facultyOf } from "@/features/catalog/faculties";

const jumpLink =
  "-my-1 whitespace-nowrap py-1 text-data underline-offset-3 hover:underline";

export async function FacultyIntro({ faculty: id }: { faculty: string }) {
  const t = await getTranslations("Faculty");
  const faculty = facultyOf(id);
  const { short } = faculty;
  const programs = facultyPrograms(id);
  const exams = new Set(programs.flatMap((p) => [p.exam, ...p.otherExams]));

  return (
    <div>
      <PageTitle size="lg">{t("title", { short })}</PageTitle>
      <p className="mt-1.5 text-balance text-[15px] text-muted-foreground">
        {t.rich("lead", {
          name: faculty.name,
          city: faculty.city,
          programs: programs.length,
          exams: exams.size,
          item: (chunks) => <span className="whitespace-nowrap">{chunks}</span>,
        })}
      </p>
      <nav
        aria-label={t("onPage")}
        className="mt-2 flex flex-wrap gap-x-5 gap-y-1 font-medium text-sm"
      >
        <a href="#scoring" className={jumpLink}>
          {t("scoringTitle")}
        </a>
        <a href="#admission" className={jumpLink}>
          {t("admissionTitle", { short })}
        </a>
      </nav>
    </div>
  );
}
