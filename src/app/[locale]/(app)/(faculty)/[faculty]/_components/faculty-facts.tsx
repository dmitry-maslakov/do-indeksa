import { getFormatter, getTranslations } from "next-intl/server";
import { currentAdmission } from "@/features/admission/admissions";
import { facultyPrograms } from "@/features/admission/programs";
import { facultyOf } from "@/features/catalog/faculties";
import { getFacts } from "@/i18n/facts";

export async function FacultyFacts({ faculty: id }: { faculty: string }) {
  const [t, facts, format] = await Promise.all([
    getTranslations("Faculty"),
    getFacts(),
    getFormatter(),
  ]);
  const faculty = facultyOf(id);
  const programs = facultyPrograms(id);
  const academicYears = new Set(
    programs.filter((p) => p.level === "academic").map((p) => p.years),
  );
  const [years] = academicYears;
  const { fees, programs: rows } = currentAdmission(id);
  const foreign = fees?.foreignTuition
    ? [facts.euro(fees.foreignTuition)]
    : programs.flatMap(({ slug, name, short = name }) => {
        const amount = rows[slug]?.foreignTuition;
        return amount ? [`${facts.euro(amount)} (${short})`] : [];
      });

  return (
    <p className="mt-4 max-w-[56ch] text-[13px] text-muted-foreground">
      {foreign.length > 0 &&
        t("foreignTuition", { amount: format.list(foreign) })}{" "}
      {academicYears.size === 1 &&
        years &&
        t("levelRule", {
          years,
          count: programs.length,
          applied: programs.some((p) => p.level === "applied") ? "yes" : "no",
        })}{" "}
      {t("university", {
        short: faculty.short,
        university: faculty.universityGenitive,
      })}
    </p>
  );
}
