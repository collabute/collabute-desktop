import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { ShareLinkInfo } from "@shared/types";
import { meetingTrailKeys } from "@renderer/features/meetings/hooks/use-meeting-trail";

const shareLinkKeys = {
  all: ["share-link"] as const,
  detail: (meetingId: string) => [...shareLinkKeys.all, meetingId] as const,
};

export function useShareLink(meetingId: string | null) {
  return useQuery({
    queryKey: shareLinkKeys.detail(meetingId ?? ""),
    queryFn: () => window.collabute.meetingShare.getShareLink(meetingId!),
    enabled: Boolean(meetingId),
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
  });
}

export function useCreateShareLink() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      meetingId,
      accessMode = "private",
    }: {
      meetingId: string;
      accessMode?: "public" | "private";
    }) => window.collabute.meetingShare.createShareLink(meetingId, accessMode),
    onSuccess: (data, { meetingId }) => {
      if (data) {
        queryClient.setQueryData<ShareLinkInfo>(
          shareLinkKeys.detail(meetingId),
          data
        );
        // A new link is a step on the meeting trail.
        void queryClient.invalidateQueries({
          queryKey: meetingTrailKeys.detail(meetingId),
        });
      }
    },
  });
}
