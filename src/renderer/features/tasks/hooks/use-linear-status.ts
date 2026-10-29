import { useQuery } from "@tanstack/react-query";

export const linearKeys = {
  all: ["linear"] as const,
  status: () => [...linearKeys.all, "status"] as const,
};

/** Get Linear integration status */
export function useLinearStatus() {
  return useQuery({
    queryKey: linearKeys.status(),
    queryFn: () => window.collabute.linear.getStatus(),
    staleTime: 3 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: true,
    refetchOnMount: "always",
    retry: 2,
  });
}
