import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { meetingKeys } from "./query-keys";
import type { MeetingListQuery } from "../../shared/types";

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
    refetchOnWindowFocus: false,
    placeholderData: keepPreviousData,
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

