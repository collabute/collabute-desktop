import { useQuery } from "@tanstack/react-query";

export const dailyBriefingKeys = {
  all: ["daily-briefing"] as const,
  current: (
    userId: string | null | undefined,
    profile: string | null | undefined
  ) => [...dailyBriefingKeys.all, "current", userId ?? "none", profile ?? "none"] as const,
};

export function useDailyBriefing(options?: {
  enabled?: boolean;
  userId?: string | null;
  profile?: string | null;
}) {
  return useQuery({
    queryKey: dailyBriefingKeys.current(options?.userId, options?.profile),
    queryFn: () => window.collabute.dailyBriefing.get(),
    enabled: options?.enabled ?? true,
    staleTime: 30 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    retry: 1,
  });
}
