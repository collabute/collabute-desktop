import { useEffect } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type Query,
  type QueryClient,
} from "@tanstack/react-query";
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

const meetingPrepQueriesKey = (meetingId: string) =>
  [...meetingKeys.all, "prep-report", meetingId] as const;

function storePrepReport(
  queryClient: QueryClient,
  meetingId: string,
  report: MeetingPrepReport
): void {
  queryClient.setQueriesData<MeetingPrepReport | null>(
    { queryKey: meetingPrepQueriesKey(meetingId) },
    report
  );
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
    queryKey: meetingPrepQueriesKey(meetingId),
  });

  const reportEventId = query.data?.calendarEventId ?? null;
  useEffect(
    () =>
      window.collabute.meetings.onPrepReady((event) => {
        const isThisMeeting =
          event.meetingId === meetingId ||
          event.calendarEventId === calendarEventId ||
          event.calendarEventId === reportEventId;
        if (!isThisMeeting) return;
        void queryClient.invalidateQueries({
          queryKey: meetingPrepQueriesKey(meetingId),
        });
      }),
    [queryClient, meetingId, calendarEventId, reportEventId]
  );

  return {
    ...query,
    data: visiblePrepReport(
      query.data,
      query.isError,
      cached.map(([, report]) => report)
    ),
  };
}

export function usePrepareMeetingPrep(meetingId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: { calendarEventId: string; regenerate: boolean }) =>
      window.collabute.meetings.preparePrepReport(request),
    onSuccess: (report) => storePrepReport(queryClient, meetingId, report),
  });
}

export function useAnswerPrepQuestion(meetingId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: { calendarEventId: string; answer: string }) =>
      window.collabute.meetings.answerPrepQuestion(request),
    onSuccess: (report) => storePrepReport(queryClient, meetingId, report),
  });
}
