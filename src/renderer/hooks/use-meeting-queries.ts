import { useQuery, useQueryClient } from "@tanstack/react-query";
import { meetingKeys } from "./query-keys";
import type {
  MeetingListResponse,
  MeetingListQuery,
  MeetingDetail,
  MeetingTranscriptResponse,
} from "../../shared/types";

/**
 * Fetch paginated meeting list with stale-while-revalidate
 * Shows cached data instantly, refreshes in background
 */
export function useMeetings(filters?: MeetingListQuery) {
  return useQuery({
    queryKey: meetingKeys.list(filters),
    queryFn: () =>
      window.collabute.meetings.list({
        page: filters?.page ?? 1,
        limit: filters?.limit ?? 100,
        status: filters?.status,
      }),
    staleTime: 2 * 60 * 1000, // 2 minutes
    gcTime: 10 * 60 * 1000, // 10 minutes
  });
}

/**
 * Fetch single meeting detail
 */
export function useMeeting(meetingId: string | null) {
  return useQuery({
    queryKey: meetingKeys.detail(meetingId ?? ""),
    queryFn: () => window.collabute.meetings.getDetail(meetingId!),
    enabled: Boolean(meetingId),
    staleTime: 1 * 60 * 1000, // 1 minute
    gcTime: 15 * 60 * 1000, // 15 minutes
  });
}

/**
 * Fetch meeting transcript
 */
export function useMeetingTranscript(meetingId: string | null) {
  return useQuery({
    queryKey: meetingKeys.transcript(meetingId ?? ""),
    queryFn: () => window.collabute.meetings.getTranscript(meetingId!),
    enabled: Boolean(meetingId),
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 30 * 60 * 1000, // 30 minutes
  });
}

/**
 * Prefetch meeting detail on hover for instant navigation
 */
export function usePrefetchMeeting() {
  const queryClient = useQueryClient();

  return (meetingId: string) => {
    queryClient.prefetchQuery({
      queryKey: meetingKeys.detail(meetingId),
      queryFn: () => window.collabute.meetings.getDetail(meetingId),
      staleTime: 1 * 60 * 1000,
    });
  };
}
