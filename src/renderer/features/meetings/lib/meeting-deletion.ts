import { t } from "@renderer/lib/i18n";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { meetingKeys } from "@renderer/hooks/query-keys";
import { cleanIpcErrorMessage } from "@renderer/lib/ipc-error";
import type { MeetingListResponse } from "@shared/types";

export interface MeetingListCacheSnapshot {
  lists: Array<[QueryKey, MeetingListResponse | undefined]>;
}

function removeMeetingFromList(
  previous: MeetingListResponse | undefined,
  meetingId: string
): MeetingListResponse | undefined {
  if (!previous) return previous;
  const meetings = previous.meetings.filter(
    (meeting) => meeting.id !== meetingId
  );
  if (meetings.length === previous.meetings.length) return previous;

  return {
    ...previous,
    meetings,
    total: Math.max(0, previous.total - 1),
  };
}

export async function optimisticallyRemoveMeetingFromCache(
  queryClient: QueryClient,
  meetingId: string
): Promise<MeetingListCacheSnapshot> {
  await queryClient.cancelQueries({ queryKey: meetingKeys.lists() });
  const lists = queryClient.getQueriesData<MeetingListResponse>({
    queryKey: meetingKeys.lists(),
  });

  queryClient.setQueriesData<MeetingListResponse>(
    { queryKey: meetingKeys.lists() },
    (previous) => removeMeetingFromList(previous, meetingId)
  );

  return { lists };
}

export function restoreMeetingListCache(
  queryClient: QueryClient,
  snapshot: MeetingListCacheSnapshot | undefined
): void {
  for (const [queryKey, data] of snapshot?.lists ?? []) {
    queryClient.setQueryData(queryKey, data);
  }
}

export function getMeetingDeletionErrorMessage(error: unknown): string {
  const message = cleanIpcErrorMessage(error);
  const normalized = message.toLowerCase();

  if (normalized.includes("ownership-backed")) {
    return t(
      "This meeting is still being finalized and can’t be deleted yet. Please try again shortly."
    );
  }

  if (
    normalized.includes("permission") ||
    normalized.includes("forbidden") ||
    normalized.includes("not authorized")
  ) {
    return t("You no longer have permission to delete this meeting.");
  }

  if (
    normalized.includes("offline") ||
    normalized.includes("connect to the internet")
  ) {
    return t("Connect to the internet, then try deleting this meeting again.");
  }

  if (
    normalized.includes("network") ||
    normalized.includes("failed to fetch") ||
    normalized.includes("connection")
  ) {
    return t(
      "We couldn’t reach Collabute. The meeting is back in your list—please try again."
    );
  }

  return t(
    "We couldn’t delete this meeting. It’s back in your list. Please try again."
  );
}
