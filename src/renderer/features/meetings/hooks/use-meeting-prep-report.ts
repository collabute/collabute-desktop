import { useQuery, useQueryClient, type Query } from "@tanstack/react-query";
import { meetingKeys } from "@renderer/hooks/query-keys";
import type { MeetingPrepReport } from "@shared/types";

export function sameMeetingPrepPlaceholder(
  meetingId: string,
  previousData: MeetingPrepReport | null | undefined,
  previousQuery: Pick<Query, "queryKey"> | undefined
): MeetingPrepReport | null | undefined {
  if (previousData === undefined || !previousQuery) return undefined;
  if (previousQuery.queryKey[2] !== meetingId) return undefined;
  return previousData;
}

export function visiblePrepReport(
  current: MeetingPrepReport | null | undefined,
  isError: boolean,
  cached: Array<MeetingPrepReport | null | undefined>
): MeetingPrepReport | null | undefined {
  if (current !== undefined) return current;
  if (!isError) return current;
  return cached.find((report) => report != null);
}

export function useMeetingPrepReport(
  meetingId: string,
  calendarEventId: string | null
) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: meetingKeys.prepReport(meetingId, calendarEventId),
    queryFn: () =>
      window.collabute.meetings.getPrepReport({
        meetingId,
        calendarEventId: calendarEventId ?? undefined,
      }),
    placeholderData: (previousData, previousQuery) =>
      sameMeetingPrepPlaceholder(meetingId, previousData, previousQuery),
    enabled: Boolean(meetingId),
    staleTime: 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
  const cached = queryClient.getQueriesData<MeetingPrepReport | null>({
    queryKey: [...meetingKeys.all, "prep-report", meetingId],
  });

  return {
    ...query,
    data: visiblePrepReport(
      query.data,
      query.isError,
      cached.map(([, report]) => report)
    ),
  };
}
