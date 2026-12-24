import { useQuery } from "@tanstack/react-query";
import { getJson } from "@/lib/get-json";

export const useReveal = (taskId: string) =>
  useQuery({
    queryKey: ["reveal", taskId],
    queryFn: ({ signal }) =>
      getJson<{ html: string }>(`/api/tasks/${taskId}/reveal`, signal),
    staleTime: Number.POSITIVE_INFINITY,
  });
