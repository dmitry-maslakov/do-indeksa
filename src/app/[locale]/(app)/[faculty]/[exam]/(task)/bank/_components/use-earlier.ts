import { skipToken, useQuery } from "@tanstack/react-query";
import type { Earlier } from "@/features/bank/queue/queue";
import { useExamPath } from "@/i18n/navigation";
import { minuteMs } from "@/lib/dates";

const path = "/api/bank/earlier";

const staleMs = 5 * minuteMs;

async function fetchEarlier(
  query: { exam: string; topic: string },
  signal: AbortSignal,
): Promise<Earlier> {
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
      ? ({ signal }) => fetchEarlier({ exam, topic }, signal)
      : skipToken,
    staleTime: staleMs,
  });
}
