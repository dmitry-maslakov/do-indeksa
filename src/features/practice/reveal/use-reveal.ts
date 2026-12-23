import { useQuery } from "@tanstack/react-query";

async function fetchSolution(
  taskId: string,
  signal: AbortSignal,
): Promise<{ html: string }> {
  const response = await fetch(`/api/tasks/${taskId}/reveal`, { signal });
  if (!response.ok)
    throw new Error(`reveal failed: ${response.status}`, {
      cause: response.status,
    });
  return response.json();
}

export const useReveal = (taskId: string) =>
  useQuery({
    queryKey: ["reveal", taskId],
    queryFn: ({ signal }) => fetchSolution(taskId, signal),
    staleTime: Number.POSITIVE_INFINITY,
  });
