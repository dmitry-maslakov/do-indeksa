import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Earlier, QueueRow } from "@/features/bank/queue/queue";
import { useExamPath } from "@/i18n/navigation";
import { minuteMs } from "@/lib/dates";
import { getJson } from "@/lib/get-json";

const path = "/api/bank/sessions";

const staleMs = 5 * minuteMs;

const urlOf = (query: { exam: string; topic: string; group?: string }) =>
  `${path}?${new URLSearchParams(query)}`;

export function useEarlier(topic: string, earlier: boolean) {
  const exam = useExamPath();
  return useQuery({
    queryKey: [path, exam, topic],
    queryFn: earlier
      ? ({ signal }) => getJson<Earlier>(urlOf({ exam, topic }), signal)
      : skipToken,
    staleTime: staleMs,
  });
}

export function useEarlierRows(topic: string) {
  const exam = useExamPath();
  const client = useQueryClient();
  return async (group: string) => {
    const rows = await client.fetchQuery({
      queryKey: [path, exam, topic, group],
      queryFn: ({ signal }) =>
        getJson<QueueRow[]>(urlOf({ exam, topic, group }), signal),
      staleTime: staleMs,
    });
    if (!rows.length)
      client.invalidateQueries({ queryKey: [path, exam, topic] });
    return rows;
  };
}
