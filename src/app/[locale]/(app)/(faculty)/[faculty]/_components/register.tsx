import { cn } from "cn";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import {
  currentAdmission,
  latestResults,
  maxPoints,
} from "@/features/admission/admissions";
import {
  FilterGroup,
  NoResults,
  ProgramSearch,
  SearchField,
} from "@/features/admission/program-search";
import { programGroups } from "@/features/admission/programs";
import { examRecord } from "@/features/catalog/exams";
import { getFacts } from "@/i18n/facts";
import { fold } from "@/lib/text";
import { ExamGroup, type Group } from "./exam-group";
import { tracks } from "./program-row";

const caption = "lg:col-span-full lg:mb-1 lg:block lg:border-b lg:pb-1";
const glance = 2;
const unit = "hidden font-normal text-subtle lg:block";
const wide = (chunks: ReactNode) => (
  <span className="hidden lg:inline">{chunks}</span>
);

const searchKey = (p: Group["programs"][number]) =>
  fold(
    [p.name, p.short ?? "", ...p.aliases, examRecord(p.exam).title].join(" "),
  );

async function ColumnHead({ faculty }: { faculty: string }) {
  const [t, facts] = await Promise.all([
    getTranslations("Faculty"),
    getFacts(),
  ]);
  const current = currentAdmission(faculty);
  const results = latestResults(faculty);
  const places = facts.schoolYear(current.year);
  const year = results ? facts.schoolYear(results.year) : "";

  return (
    <div
      aria-hidden="true"
      className={cn(
        tracks,
        "sticky top-0 z-2 border-y bg-background py-2 font-medium text-muted-foreground text-xs lg:items-end lg:text-right",
      )}
    >
      <div className="hidden text-left lg:block">{t("colProgram")}</div>
      <div className="lg:grid lg:grid-cols-2 lg:gap-x-4">
        <span className={caption}>{t("colPlaces", { year: places })}</span>
        <span className={unit}>{t("budget")}</span>
        <span className={unit}>{t("self")}</span>
      </div>
      <div>
        <span className={caption}>
          {t.rich("colTuition", { year: places, wide })}
        </span>{" "}
        <span className="lg:block lg:font-normal lg:text-subtle">
          {t.rich("colTuitionUnit", { wide })}
        </span>
      </div>
      {results && (
        <div className="lg:grid lg:grid-cols-2 lg:gap-x-4">
          <span className={caption}>
            {t.rich("colCutoffs", {
              year,
              max: String(maxPoints(current)),
              wide,
            })}
          </span>
          <span className={unit}>{t("budget")}</span>
          <span className={unit}>{t("self")}</span>
        </div>
      )}
    </div>
  );
}

export async function Register({ faculty }: { faculty: string }) {
  const t = await getTranslations("Faculty");
  const groups: Group[] = programGroups(faculty).map((group) => ({
    ...group,
    keys: (group.programs.length > 0 ? group.programs : group.accepting).map(
      searchKey,
    ),
  }));
  const open = groups.filter((g) => g.exam.open);
  const closed = groups.filter((g) => !g.exam.open);
  const tables = groups.filter((g) => g.programs.length > 0);
  const all = tables.flatMap((g) => g.keys);
  const first = tables.find((g) => g.exam.open);
  const lead = (
    <>
      <FilterGroup keys={all}>
        <ColumnHead faculty={faculty} />
      </FilterGroup>
      <NoResults />
    </>
  );

  return (
    <ProgramSearch keys={all}>
      {all.length > glance && (
        <SearchField controls="registar" className="mt-3 lg:mt-6 lg:w-90" />
      )}
      <div id="registar" className="lg:mt-2">
        {open.map((group) => (
          <ExamGroup
            key={group.exam.id}
            faculty={faculty}
            group={group}
            lead={group === first && lead}
          />
        ))}
        {!first && lead}
        {closed.length > 0 && (
          <FilterGroup keys={closed.flatMap((g) => g.keys)}>
            <div className="pt-9">
              <h2 className="font-semibold text-lg tracking-normal">
                {t("others")}
              </h2>
              <p className="mt-0.5 text-[15px] text-muted-foreground">
                {t("othersNote")}
              </p>
            </div>
          </FilterGroup>
        )}
        {closed.map((group) => (
          <ExamGroup key={group.exam.id} faculty={faculty} group={group} />
        ))}
      </div>
    </ProgramSearch>
  );
}
