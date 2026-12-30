import { cn } from "cn";
import { mapValues, partition } from "es-toolkit";
import { ArrowRightIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Fragment, type ReactNode } from "react";
import { ExamBadge } from "@/features/catalog/exam-badge";
import {
  type ExamGroup,
  examGroups,
  examHours,
  examOf,
  listedExams,
} from "@/features/catalog/exams";
import { officialYears } from "@/features/variants/variants";
import { Link } from "@/i18n/navigation";

const whole = (chunks: ReactNode) => (
  <span className="whitespace-nowrap">{chunks}</span>
);

const card =
  "flex min-h-19 items-center gap-3 rounded-3xl bg-muted py-3 pr-3 pl-2.5 md:min-h-21 md:w-min md:min-w-115 md:gap-3.5 md:px-3.5 md:text-left";

interface ExamCardProps {
  exam: ExamGroup["exams"][number];
  faculty: ExamGroup;
}

function ExamTitle({
  exam,
  children,
}: {
  exam: ExamCardProps["exam"];
  children: ReactNode;
}) {
  return (
    <>
      <ExamBadge exam={exam} size="md" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 md:gap-0">
        <span className="font-semibold text-base leading-[21px] wrap-anywhere md:text-[17px] md:leading-[23px]">
          {exam.name}
        </span>
        <span className="font-medium text-[13px] leading-4.5 md:whitespace-nowrap md:text-sm md:leading-5">
          {children}
        </span>
      </span>
    </>
  );
}

function PlannedExam({ exam, faculty }: ExamCardProps) {
  const t = useTranslations("Landing");

  return (
    <div className={card}>
      <ExamTitle exam={exam}>
        {t("place", { faculty: faculty.short, city: faculty.city })}
      </ExamTitle>
      <span className="shrink-0 px-2 font-medium text-[13px] text-muted-foreground md:px-4 md:text-[15px]">
        {t("planned")}
      </span>
    </div>
  );
}

function ExamButton({ exam, faculty }: ExamCardProps) {
  const t = useTranslations("Landing");
  const years = officialYears(exam.id);
  const record = examOf(exam.id);
  const place = { faculty: faculty.short, city: faculty.city, whole };

  return (
    <Link
      exam={exam.path}
      href="/"
      className={cn(
        card,
        "group outline-none transition-colors hover:bg-untouched focus-visible:ring-2 focus-visible:ring-ring",
      )}
    >
      <ExamTitle exam={exam}>
        {years
          ? t.rich("placeYears", { ...place, ...mapValues(years, String) })
          : t.rich("placeFormat", {
              ...place,
              tasks: record.positions.length,
              hours: examHours(record),
            })}
      </ExamTitle>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-card font-semibold text-[15px] leading-5 md:w-auto md:gap-2 md:pr-3 md:pl-4">
        <span className="max-md:sr-only">{t("start")}</span>
        <ArrowRightIcon
          aria-hidden
          className="size-4 transition-transform group-hover:translate-x-0.5"
        />
      </span>
    </Link>
  );
}

export function ExamChoice() {
  const t = useTranslations("Landing");
  const locale = useLocale();
  const groups = examGroups(locale);
  const several = groups.length > 1;
  const [planned, open] = partition(
    listedExams(locale).flatMap((group) =>
      group.exams.map((exam) => ({ exam, faculty: group })),
    ),
    ({ exam }) => exam.planned,
  );

  return (
    <>
      <p className="mt-8 font-semibold text-[17px] leading-6 md:mt-12 md:text-lg md:leading-6.5">
        {t("choose")}
      </p>
      <div className="mt-3 flex flex-col gap-2 md:mt-4 md:w-full md:max-w-250 md:flex-row md:flex-wrap md:justify-center md:gap-x-4 md:gap-y-3">
        {open.map(({ exam, faculty }) => (
          <ExamButton key={exam.id} exam={exam} faculty={faculty} />
        ))}
        {planned.map(({ exam, faculty }) => (
          <PlannedExam key={exam.id} exam={exam} faculty={faculty} />
        ))}
      </div>
      <p className="mt-4 font-medium text-[15px] md:mt-5 md:text-base">
        {several && `${t("unsure")} `}
        <span className="inline-block">
          {groups.map(({ id, short }, i) => (
            <Fragment key={id}>
              {i > 0 && " · "}
              <Link
                serbian
                href={`/${id}`}
                className="rounded-sm text-data outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {several
                  ? whole(t("programsOf", { faculty: short }))
                  : t("byProgram")}
              </Link>
            </Fragment>
          ))}
        </span>
      </p>
    </>
  );
}
