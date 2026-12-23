import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Earlier, QueueRow } from "@/features/bank/queue/queue";
import { useExamPath } from "@/i18n/navigation";
import { minuteMs } from "@/lib/dates";

const path = "/api/bank/sessions";

const staleMs = 5 * minuteMs;

async function fetchEarlier<T>(
  query: { exam: string; topic: string; group?: string },
  signal: AbortSignal,
): Promise<T> {
  const params = new URLSearchParams(query);
  const response = await fetch(`${path}?${params}`, { signal });
  if (!response.ok)
    throw new Error(`${path} failed: ${response.status}`, {
      cause: response.status,
    });
  return response.json();
}

export function useEarlier(topic: string, earlier: boolean) {
  const exam = useExamPath();
  return useQuery({
    queryKey: [path, exam, topic],
    queryFn: earlier
      ? ({ signal }) => fetchEarlier<Earlier>({ exam, topic }, signal)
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
        fetchEarlier<QueueRow[]>({ exam, topic, group }, signal),
      staleTime: staleMs,
    });
    if (!rows.length)
      client.invalidateQueries({ queryKey: [path, exam, topic] });
    return rows;
  };
}
