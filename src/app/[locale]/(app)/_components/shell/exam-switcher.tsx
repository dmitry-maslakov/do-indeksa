"use client";

import { cn } from "cn";
import { compact } from "es-toolkit";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ExamBadge } from "@/features/catalog/exam-badge";
import type { ExamGroup } from "@/features/catalog/exams";
import { Link } from "@/i18n/navigation";
import { rememberExam } from "@/lib/cookies";
import { useOpen } from "@/lib/use-open";

interface ExamSwitcherProps {
  groups: ExamGroup[];
  current: string;
}

type Entries = ReturnType<typeof entriesOf>;

interface ExamListProps {
  entries: Entries;
  links: ExamLink[];
  pill: string;
}

interface ExamLink {
  label: string;
  exam?: string | null;
  serbian?: boolean;
  href: string | typeof pickAll;
}

const sheetRow =
  "flex min-h-12 flex-1 items-center gap-3 rounded-lg px-2 py-1.5";
const pickAll = { pathname: "/", query: { pick: "1" } };

function entriesOf(groups: ExamGroup[], current: string) {
  return groups.map(({ exams, ...group }) => ({
    ...group,
    exams: exams.map((exam) => ({
      ...exam,
      checked: exam.id === current,
    })),
  }));
}

export function ExamSwitcher({ groups, current }: ExamSwitcherProps) {
  const t = useTranslations("ExamSwitcher");
  const subjects = useTranslations("Subjects");
  const group = groups.find((g) => g.exams.some((e) => e.id === current));
  const exam = group?.exams.find((e) => e.id === current);
  if (!group || !exam) return null;
  const pill = t("title", { faculty: group.short, exam: exam.title });
  const uncoded = group.exams.filter((e) => e.code === "none" && !e.planned);
  const alone = exam.code === "none" && uncoded.length === 1;
  const entries = entriesOf(groups, current);
  const links: ExamLink[] = compact([
    exam.about && {
      label: t("about", {
        exam: exam.code,
        subject: subjects("name", { subject: exam.subject }),
      }),
      exam: exam.path,
      href: "/about",
    },
    {
      label: t("faculty", { faculty: group.short }),
      serbian: true,
      href: `/${group.id}`,
    },
    { label: t("all"), exam: null, href: pickAll },
  ]);

  return (
    <>
      <ExamMenu entries={entries} links={links} pill={pill} />
      <ExamSheet
        entries={entries}
        links={links}
        pill={pill}
        label={alone ? group.short : pill}
        short={alone ? group.short : exam.title}
      />
    </>
  );
}

function ExamRow({ exam }: { exam: Entries[number]["exams"][number] }) {
  const t = useTranslations("ExamSwitcher");

  return (
    <>
      <ExamBadge exam={exam} size="pill" />
      <span className="min-w-0 flex-1">{exam.name}</span>
      {exam.planned && (
        <span className="font-normal text-[13px] text-muted-foreground">
          {t("planned")}
        </span>
      )}
      {exam.checked && <CheckIcon className="size-4 max-md:size-4.5" />}
    </>
  );
}

function ExamMenu({ entries, links, pill }: ExamListProps) {
  const t = useTranslations("ExamSwitcher");
  const [open, setOpen] = useOpen();

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 rounded-full bg-untouched pr-2.5 pl-3.5 font-medium max-md:hidden"
          />
        }
      >
        {pill}
        <ChevronDownIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        aria-label={t("label")}
        aria-labelledby={undefined}
        sideOffset={12}
        className="w-90 rounded-xl p-1.5"
      >
        {entries.map((group) => (
          <DropdownMenuGroup key={group.id} className="flex flex-col pb-1">
            <DropdownMenuLabel className="px-2.5 pt-2 pb-1 font-normal text-subtle">
              {t("group", { faculty: group.short, city: group.city })}
            </DropdownMenuLabel>
            {group.exams.map((exam) => (
              <DropdownMenuItem
                key={exam.id}
                {...(exam.planned
                  ? { disabled: true }
                  : {
                      role: "menuitemradio",
                      "aria-checked": exam.checked,
                      onClick: () => rememberExam(exam.id),
                      render: <Link exam={exam.path} href="/" />,
                    })}
                className="min-h-10 gap-2.5 rounded-md px-2.5 py-1.5 font-medium aria-checked:bg-muted data-disabled:opacity-100"
              >
                <ExamRow exam={exam} />
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        ))}
        <DropdownMenuSeparator className="mx-1 mt-0.5 mb-1.5" />
        {links.map((link) => (
          <DropdownMenuItem
            key={link.label}
            render={
              <Link exam={link.exam} serbian={link.serbian} href={link.href} />
            }
            className="h-10 justify-between rounded-md px-2.5 font-medium text-data focus:text-data focus:**:text-data"
          >
            {link.label}
            <span aria-hidden="true">→</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ExamSheet({
  entries,
  links,
  pill,
  label,
  short,
}: ExamListProps & { label: string; short: string }) {
  const t = useTranslations("ExamSwitcher");
  const [open, setOpen] = useOpen();

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            aria-label={pill}
            className="h-8 gap-1 rounded-full bg-untouched pr-2 pl-3 font-medium text-[13px] leading-4.5 md:hidden"
          />
        }
      >
        <span className="max-xs:hidden">{label}</span>
        <span className="xs:hidden">{short}</span>
        <ChevronDownIcon className="size-3.5" />
      </DrawerTrigger>
      <DrawerContent title={t("label")}>
        <DrawerBody className="flex flex-col overflow-y-auto px-4 pb-6">
          <p
            aria-hidden="true"
            className="mb-1 font-semibold text-[17px] leading-6"
          >
            {t("label")}
          </p>
          {entries.map((group) => {
            const place = t("group", {
              faculty: group.short,
              city: group.city,
            });
            return (
              <div key={group.id}>
                <p
                  aria-hidden="true"
                  className="pt-2.5 pb-1 text-subtle text-xs"
                >
                  {place}
                </p>
                <ul aria-label={place}>
                  {group.exams.map((exam) => (
                    <li
                      key={exam.id}
                      className="-mx-2 flex font-medium text-[15px] leading-5"
                    >
                      {exam.planned ? (
                        <span className={sheetRow}>
                          <ExamRow exam={exam} />
                        </span>
                      ) : (
                        <Link
                          exam={exam.path}
                          href="/"
                          aria-current={exam.checked || undefined}
                          onClick={() => {
                            rememberExam(exam.id);
                            setOpen(false);
                          }}
                          className={cn(sheetRow, "aria-[current]:bg-muted")}
                        >
                          <ExamRow exam={exam} />
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          <hr className="my-2" />
          {links.map((link) => (
            <Link
              key={link.label}
              exam={link.exam}
              serbian={link.serbian}
              href={link.href}
              onClick={() => setOpen(false)}
              className="flex min-h-12 items-center justify-between font-medium text-[15px] text-data leading-5"
            >
              {link.label}
              <span aria-hidden="true">→</span>
            </Link>
          ))}
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  );
}
