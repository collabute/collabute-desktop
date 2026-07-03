import { useQuery } from "@tanstack/react-query";

export const morningBriefingKeys = {
  all: ["morning-briefing"] as const,
  current: () => [...morningBriefingKeys.all, "current"] as const,
};

export function useMorningBriefing(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: morningBriefingKeys.current(),
    queryFn: () => window.collabute.morningBriefing.get(),
    enabled: options?.enabled ?? true,
    staleTime: 30 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    retry: 1,
  });
}
