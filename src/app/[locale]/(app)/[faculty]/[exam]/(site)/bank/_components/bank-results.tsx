import { useLocale, useTranslations } from "next-intl";
import { getLocale } from "next-intl/server";
import { type ReactNode, Suspense } from "react";
import { LoadFailed } from "@/components/load-failed";
import { PersonalBoundary } from "@/components/personal-boundary";
import { resultsShown } from "@/features/bank/bank-events";
import { BankList } from "@/features/bank/bank-list";
import { BankTabs } from "@/features/bank/bank-tabs";
import { activeFilters, filterLabel } from "@/features/bank/filter-summary";
import { BankFilters } from "@/features/bank/filters/bank-filters";
import { FilterLabel } from "@/features/bank/filters/filter-label";
import { FilterSearch } from "@/features/bank/filters/filter-search";
import { FiltersSheet } from "@/features/bank/filters/filters-sheet";
import {
  bankHref,
  loadBankFilters,
  pagedTopic,
  serializeBankFilters,
} from "@/features/bank/params";
import { type BankQuery, findTasks } from "@/features/bank/search";
import { examOf, inExam } from "@/features/catalog/exams";
import type { TaskSummary } from "@/features/catalog/tasks";
import { redirect } from "@/i18n/navigation";
import { EmptyResults } from "./empty-results";
import { loadPersonal } from "./personal";
import { ResultsHead } from "./results-head";

interface BankProps
  extends Pick<PageProps<"/[locale]/[faculty]/[exam]/bank">, "searchParams"> {
  examId: string;
  topic: string | null;
  offset?: number;
}

interface View {
  filters: BankQuery;
  tasks: TaskSummary[];
  personal?: ReturnType<typeof loadPersonal>;
}

interface LoadedProps {
  view: Promise<View>;
  render: (view: View) => ReactNode;
}

async function loadView({
  examId,
  topic,
  offset = 0,
  searchParams,
}: BankProps): Promise<View> {
  const { topics, placeTopics } = examOf(examId);
  const loaded = await loadBankFilters(searchParams);
  const number = placeTopics.length > 0 ? loaded.number : null;
  const filters = { ...loaded, topic, number };
  if ((offset > 0 && !pagedTopic(filters)) || number !== loaded.number) {
    redirect({
      href: inExam(examId, bankHref(filters)),
      locale: await getLocale(),
    });
  }
  const personal = loadPersonal(examId, topic ?? topics[0] ?? "");
  const statuses = filters.status ? (await personal).statuses : undefined;
  return { filters, tasks: findTasks(examId, filters, statuses), personal };
}

const Loaded = async ({ view, render }: LoadedProps) => render(await view);

export function Bank(props: BankProps) {
  const { examId, topic, offset = 0 } = props;
  const t = useTranslations("Bank");
  const locale = useLocale();
  const shell = { filters: { topic }, tasks: findTasks(examId, { topic }) };
  const loaded = loadView(props);
  const stream = (
    render: LoadedProps["render"],
    failed: ReactNode = render(shell),
  ) => (
    <PersonalBoundary fallback={failed}>
      <Suspense fallback={render(shell)}>
        <Loaded view={loaded} render={render} />
      </Suspense>
    </PersonalBoundary>
  );
  const start = `/bank/start/${topic ?? examOf(examId).topics[0]}`;
  const tabs = stream(({ filters, personal }) => {
    const target = { start, list: bankHref(filters), pending: !personal };
    const plain = <BankTabs {...target} />;
    return (
      <PersonalBoundary fallback={plain}>
        <Suspense fallback={plain}>
          <BankTabs {...target} pick={personal?.then((p) => p.pick)} />
        </Suspense>
      </PersonalBoundary>
    );
  });

  return (
    <div className="grid grid-cols-1 items-start gap-14 lg:grid-cols-[320px_minmax(0,1fr)]">
      <aside className="sticky top-3 hidden flex-col gap-4 rounded-2xl bg-muted p-4 lg:flex">
        {tabs}
        <BankFilters examId={examId} topic={topic} variant="card">
          <FilterLabel text={t("search")}>
            <FilterSearch
              aria-label={t("search")}
              placeholder={t("searchPlaceholder")}
            />
          </FilterLabel>
        </BankFilters>
      </aside>
      <section className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-col gap-3 px-1 lg:hidden">
          {tabs}
          <div className="flex gap-2">
            <FilterSearch
              aria-label={t("search")}
              placeholder={t("searchPlaceholder")}
              className="flex-1"
            />
            <FiltersSheet
              label={stream(({ filters }) =>
                t("filters", {
                  count: activeFilters(examId, filters, t, locale).length,
                }),
              )}
              show={stream(({ tasks }) => t("show", { count: tasks.length }))}
            >
              <BankFilters examId={examId} topic={topic} />
            </FiltersSheet>
          </div>
        </div>
        {stream(
          (view) => (
            <BankResults examId={examId} offset={offset} {...view} />
          ),
          <LoadFailed />,
        )}
      </section>
    </div>
  );
}

interface BankResultsProps extends View {
  examId: string;
  offset: number;
}

function BankResults({
  examId,
  filters,
  tasks,
  offset,
  personal,
}: BankResultsProps) {
  const t = useTranslations("Bank");
  const locale = useLocale();
  const search = serializeBankFilters(filters);

  return (
    <>
      <ResultsHead
        key={search}
        count={tasks.length}
        label={filterLabel(examId, filters, t, locale)}
        shown={personal && resultsShown(filters, tasks.length)}
      />
      {tasks.length === 0 ? (
        <EmptyResults />
      ) : (
        <BankList
          tasks={tasks}
          search={search}
          offset={offset}
          paged={pagedTopic(filters)}
          statuses={personal?.then((p) => p.statuses)}
        />
      )}
    </>
  );
}
