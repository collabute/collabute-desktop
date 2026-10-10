import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { MeetingTrailResponse } from "@shared/types";
import { isTrailActive } from "@renderer/features/meetings/lib/meeting-trail-presenter";

export const meetingTrailKeys = {
  all: ["meeting-trail"] as const,
  detail: (meetingId: string | null) => [...meetingTrailKeys.all, meetingId] as const,
};

/** While a coding agent works or a PR is open, check back this often. */
const ACTIVE_REFETCH_MS = 30_000;

/**
 * What happened because of a meeting: tickets, messages, agent runs and pull
 * requests. Resolves to null when the trail can't load, so the panel hides.
 */
export function useMeetingTrail(meetingId: string | null) {
  return useQuery({
    queryKey: meetingTrailKeys.detail(meetingId),
    queryFn: async (): Promise<MeetingTrailResponse | null> =>
      meetingId ? window.collabute.meetingTrail.get(meetingId) : null,
    enabled: Boolean(meetingId),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: true,
    refetchInterval: (query) => (isTrailActive(query.state.data) ? ACTIVE_REFETCH_MS : false),
    refetchIntervalInBackground: false,
  });
}

/**
 * Note a share the server can't see (a Gmail draft opened from the app), then
 * refresh the trail. Best effort; the share itself already happened.
 */
export function useRecordMeetingShare(meetingId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (share: { channel: "email"; target: string }) =>
      meetingId ? window.collabute.meetingTrail.recordShare(meetingId, share) : false,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: meetingTrailKeys.detail(meetingId) }),
  });
}
