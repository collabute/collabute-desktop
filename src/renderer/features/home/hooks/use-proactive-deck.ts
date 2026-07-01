import { useQuery } from "@tanstack/react-query";

export const proactiveDeckKeys = {
  all: ["proactive-deck"] as const,
  current: (
    userId: string | null | undefined,
    profile: string | null | undefined
  ) => [
    ...proactiveDeckKeys.all,
    "current",
    userId ?? "none",
    profile ?? "none",
  ] as const,
};

export function useProactiveDeck(options?: {
  enabled?: boolean;
  userId?: string | null;
  profile?: string | null;
}) {
  return useQuery({
    queryKey: proactiveDeckKeys.current(options?.userId, options?.profile),
    queryFn: () => window.collabute.proactiveDeck.get(),
    enabled: options?.enabled ?? true,
    staleTime: 10 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    retry: 1,
  });
}
