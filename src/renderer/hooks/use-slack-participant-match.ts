import { useQuery } from "@tanstack/react-query";
import type { SlackRecipientMatch } from "../../shared/types";

interface UseSlackParticipantMatchResult {
  data: SlackRecipientMatch[];
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
}

/**
 * Hook to fetch Slack user matches for meeting participants.
 * Uses the participant emails to look up corresponding Slack users.
 */
export function useSlackParticipantMatch(
  meetingId: string,
  participantEmails: string[],
  enabled = true,
): UseSlackParticipantMatchResult {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["slack-participant-match", meetingId, participantEmails],
    queryFn: async () => {
      if (participantEmails.length === 0) {
        return [];
      }

      const result = await window.collabute.slack.matchParticipants(
        meetingId,
        participantEmails,
      );

      if (!result.success || !result.matches) {
        throw new Error(result.error ?? "Failed to match participants");
      }

      return result.matches;
    },
    enabled: enabled && participantEmails.length > 0,
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 30 * 60 * 1000, // 30 minutes
    retry: 1,
  });

  return {
    data: data ?? [],
    isLoading,
    error: error as Error | null,
    refetch,
  };
}
