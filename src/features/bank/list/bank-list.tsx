import { getLocale } from "next-intl/server";
import type { TaskStatuses } from "@/features/progress/status";
import { bankPage } from "../feed";
import type { TaskSummary } from "../search";
import { BankFeed } from "./bank-feed";

interface BankListProps {
  tasks: TaskSummary[];
  search: string;
  offset: number;
  paged?: string;
  statuses?: Promise<TaskStatuses>;
}

export async function BankList({
  tasks,
  search,
  offset,
  paged,
  statuses,
}: BankListProps) {
  const first = await bankPage(tasks, offset, await getLocale());
  return (
    <BankFeed
      key={[search, ...first.items.map((card) => card.id)].join()}
      search={search}
      first={first}
      offset={offset}
      paged={paged}
      statuses={statuses}
    />
  );
}
