import { cn } from "cn";
import { useLocale } from "next-intl";
import { UserMenu } from "@/features/account/user-menu";
import { listedExams } from "@/features/catalog/exams";
import { ExamSwitcher } from "./exam-switcher";
import { LocaleSwitcher } from "./locale-switcher";
import { Logo } from "./logo";
import { NavLinks } from "./nav-links";

interface TopNavProps {
  exam?: string;
  languages: boolean;
  className?: string;
}

export function TopNav({ exam, languages, className }: TopNavProps) {
  const locale = useLocale();
  return (
    <header
      className={cn(
        "flex min-h-14 flex-wrap items-center gap-2 px-4 py-2 xs:gap-3 md:gap-4 lg:min-h-18 lg:gap-7 lg:px-10 print:hidden",
        className,
      )}
    >
      <Logo />
      {exam && (
        <>
          <ExamSwitcher groups={listedExams(locale)} current={exam} />
          <NavLinks />
        </>
      )}
      <div className="ml-auto flex shrink-0 items-center gap-2 xs:gap-2.5 md:gap-4">
        {languages && <LocaleSwitcher />}
        <UserMenu inExam={Boolean(exam)} />
      </div>
    </header>
  );
}
