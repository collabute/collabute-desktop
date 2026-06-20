import { useQuery } from "@tanstack/react-query";

export const memoryKeys = {
  all: ["memory"] as const,
  connections: (meetingId: string) =>
    [...memoryKeys.all, "connections", meetingId] as const,
};

export function useMeetingConnections(meetingId: string) {
  return useQuery({
    queryKey: memoryKeys.connections(meetingId),
    queryFn: () => window.collabute.memory.getMeetingConnections(meetingId),
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    enabled: !!meetingId,
    retry: 1,
  });
}
