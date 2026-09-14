import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect } from "react";
import { meetingKeys } from "@renderer/hooks/query-keys";
import {
  optimisticallyRemoveMeetingFromCache,
  restoreMeetingListCache,
} from "@renderer/features/meetings/lib/meeting-deletion";
import type {
  MeetingListQuery,
  CreateMeetingInternalShareInput,
  CreateMeetingInternalShareResult,
  RevokeMeetingInternalShareInput,
  MeetingDetail,
  MeetingListItem,
  MeetingListResponse,
  MeetingModeChangedEvent,
  TranscriptSegment,
} from "@shared/types";

export const MISSING_OVERVIEW_REFETCH_INTERVAL_MS = 1_000;
export const MISSING_TRANSCRIPT_FAST_REFETCH_MS = 1_000;

export function getMissingOverviewRefetchInterval(
  meeting:
    | Pick<MeetingDetail, "brief" | "hasTranscription" | "status">
    | null
    | undefined
): number | false {
  if (!meeting || meeting.brief?.trim()) return false;

  if (
    meeting.status === "PROCESSING" ||
    meeting.status === "TRANSCRIPT_READY" ||
    (meeting.status === "COMPLETED" && meeting.hasTranscription)
  ) {
    return MISSING_OVERVIEW_REFETCH_INTERVAL_MS;
  }

  return false;
}

export function getMissingTranscriptRefetchInterval(
  transcript: unknown,
  meeting: Pick<MeetingDetail, "hasTranscription" | "status"> | null | undefined
): number | false {
  if (transcript || !meeting) return false;
  if (
    meeting.status === "PROCESSING" ||
    meeting.status === "TRANSCRIPT_READY" ||
    (meeting.status === "COMPLETED" && meeting.hasTranscription)
  ) {
    return MISSING_TRANSCRIPT_FAST_REFETCH_MS;
  }
  return false;
}

/**
 * Fetch paginated meeting list with stale-while-revalidate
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
    refetchInterval: (query) =>
      getMissingOverviewRefetchInterval(query.state.data),
    refetchOnWindowFocus: true,
    placeholderData: keepPreviousData,
  });
}

/**
 * Permanently delete a meeting and remove every meeting-specific cache entry.
 */
export function useDeleteMeeting() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (meetingId: string) =>
      window.collabute.meetings.delete(meetingId),
    onMutate: (meetingId) =>
      optimisticallyRemoveMeetingFromCache(queryClient, meetingId),
    onError: (_, __, snapshot) => {
      restoreMeetingListCache(queryClient, snapshot);
    },
    onSuccess: (_, meetingId) => {
      queryClient.removeQueries({ queryKey: meetingKeys.detail(meetingId) });
      queryClient.removeQueries({
        queryKey: meetingKeys.transcript(meetingId),
      });
      queryClient.removeQueries({
        queryKey: meetingKeys.liveTranscript(meetingId),
      });
      queryClient.removeQueries({ queryKey: meetingKeys.notes(meetingId) });
      queryClient.removeQueries({ queryKey: meetingKeys.messages(meetingId) });
      queryClient.removeQueries({
        queryKey: meetingKeys.internalShares(meetingId),
      });
    },
  });
}

/**
 * Listens for backend/desktop MEETING_MODE_CHANGED events and patches the
 * cached meeting detail + list entries so the UI (badge, transcript render)
 * reflects the new mode without a refetch round-trip.
 */
export function useMeetingModeSync(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    const unsubscribe = window.collabute.transcription.onMeetingModeChanged(
      (event: MeetingModeChangedEvent) => {
        queryClient.setQueryData<MeetingDetail>(
          meetingKeys.detail(event.meetingId),
          (prev) => (prev ? { ...prev, mode: event.mode } : prev)
        );

        queryClient.setQueriesData<MeetingListResponse>(
          { queryKey: meetingKeys.lists() },
          (prev) => {
            if (!prev) return prev;
            let changed = false;
            const meetings = prev.meetings.map((m: MeetingListItem) => {
              if (m.id === event.meetingId && m.mode !== event.mode) {
                changed = true;
                return { ...m, mode: event.mode };
              }
              return m;
            });
            return changed ? { ...prev, meetings } : prev;
          }
        );
      }
    );
    return unsubscribe;
  }, [queryClient]);
}

/**
 * Fetch meeting transcript
 */
export function useMeetingTranscript(
  meetingId: string | null,
  meeting?: Pick<MeetingDetail, "hasTranscription" | "status"> | null
) {
  return useQuery({
    queryKey: meetingKeys.transcript(meetingId ?? ""),
    queryFn: () => window.collabute.meetings.getTranscript(meetingId!),
    enabled: Boolean(meetingId),
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 30 * 60 * 1000, // 30 minutes
    refetchInterval: (query) =>
      getMissingTranscriptRefetchInterval(query.state.data, meeting),
    refetchOnWindowFocus: true,
  });
}

/**
 * Read live segments captured by the app-level transcript subscription. The
 * cache remains available while MeetingDetail is unmounted, so navigating
 * away cannot discard earlier speech or miss updates received in the interim.
 */
export function useLiveMeetingTranscript(meetingId: string | null) {
  const { data = [] } = useQuery<TranscriptSegment[]>({
    queryKey: meetingKeys.liveTranscript(meetingId ?? ""),
    queryFn: async () => [],
    enabled: false,
    initialData: [],
    staleTime: Infinity,
    gcTime: Infinity,
  });

  return data;
}

export interface MeetingMessage {
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

/**
 * Fetch meeting AI conversation messages
 */
export function useMeetingMessages(meetingId: string | null) {
  return useQuery({
    queryKey: meetingKeys.messages(meetingId ?? ""),
    queryFn: async () => {
      const result = await window.collabute.meetings.getMessages(meetingId!);
      return result?.messages ?? [];
    },
    enabled: Boolean(meetingId),
    staleTime: 1 * 60 * 1000, // 1 minute
    gcTime: 10 * 60 * 1000, // 10 minutes
  });
}

export function useMeetingInternalShares(meetingId: string | null) {
  return useQuery({
    queryKey: meetingKeys.internalShares(meetingId ?? ""),
    queryFn: () => window.collabute.meetings.getInternalShares(meetingId!),
    enabled: Boolean(meetingId),
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
  });
}

export function useCreateMeetingInternalShares(meetingId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateMeetingInternalShareInput) =>
      window.collabute.meetings.createInternalShares(meetingId, input),
    onSuccess: (result: CreateMeetingInternalShareResult) => {
      queryClient.setQueryData(
        meetingKeys.internalShares(meetingId),
        result.shares
      );
      queryClient.invalidateQueries({
        queryKey: meetingKeys.detail(meetingId),
      });
      queryClient.invalidateQueries({ queryKey: meetingKeys.lists() });
    },
  });
}

export function useRevokeMeetingInternalShare(meetingId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: RevokeMeetingInternalShareInput) =>
      window.collabute.meetings.revokeInternalShare(meetingId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: meetingKeys.internalShares(meetingId),
      });
      queryClient.invalidateQueries({
        queryKey: meetingKeys.detail(meetingId),
      });
      queryClient.invalidateQueries({ queryKey: meetingKeys.lists() });
    },
  });
}
