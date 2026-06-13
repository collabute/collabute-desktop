import { useQuery } from "@tanstack/react-query";
import type { TeamsRecipientMatch } from "../../shared/types";

interface UseTeamsParticipantMatchResult {
  data: TeamsRecipientMatch[];
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
}

/**
 * Hook to fetch Microsoft Teams user matches for meeting participants.
 * Uses the participant emails to look up corresponding Teams (AAD) users.
 */
export function useTeamsParticipantMatch(
  meetingId: string,
  participantEmails: string[],
  enabled = true
): UseTeamsParticipantMatchResult {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["teams-participant-match", meetingId, participantEmails],
    queryFn: async () => {
      if (participantEmails.length === 0) {
        return [];
      }

      const result = await window.collabute.teams.matchParticipants(
        meetingId,
        participantEmails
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
