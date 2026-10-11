import { useMemo } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import type { MeetingTrailResponse, ScheduleRun } from "@shared/types";
import { meetingKeys, scheduleKeys } from "@renderer/hooks/query-keys";
import { meetingTrailKeys } from "@renderer/features/meetings/hooks/use-meeting-trail";
import {
  buildWeeklyReceipt,
  meetingsThisWeek,
  type WeeklyReceipt,
} from "../lib/weekly-receipt";

/** Enough for a heavy week without fanning out dozens of requests. */
const MAX_TRAILS = 25;
const MAX_ROUTINES = 20;

function combineResults<T>(
  results: ReadonlyArray<{ data: T | undefined; isLoading: boolean }>
) {
  return {
    data: results.map((result) => result.data),
    loading: results.some((result) => result.isLoading),
  };
}

/**
 * Loads what the receipt counts: this week's meetings, their trails
 * (decisions, tickets, follow-ups, merges) and routine runs. Shares cache keys
 * and response shapes with the meetings, trail and routines hooks.
 */
export function useWeeklyReceipt({
  now,
  enabled,
}: {
  now: Date;
  enabled: boolean;
}): { receipt: WeeklyReceipt | null; loading: boolean } {
  const meetingsQuery = useQuery({
    queryKey: meetingKeys.list(undefined),
    queryFn: () => window.collabute.meetings.list({ page: 1, limit: 100 }),
    enabled,
    staleTime: 2 * 60 * 1000,
  });

  const weekMeetings = useMemo(
    () =>
      meetingsThisWeek(meetingsQuery.data?.meetings ?? [], now).slice(
        0,
        MAX_TRAILS
      ),
    [meetingsQuery.data, now]
  );

  const trails = useQueries({
    queries: weekMeetings.map((meeting) => ({
      queryKey: meetingTrailKeys.detail(meeting.id),
      queryFn: (): Promise<MeetingTrailResponse | null> =>
        window.collabute.meetingTrail.get(meeting.id),
      enabled,
      staleTime: 60_000,
    })),
    // Combined results are memoised by react-query, so they're stable deps.
    combine: combineResults,
  });

  const schedulesQuery = useQuery({
    queryKey: scheduleKeys.list(),
    queryFn: async () => (await window.collabute.schedules.list()).schedules,
    enabled,
    staleTime: 30 * 1000,
  });

  const runs = useQueries({
    queries: (schedulesQuery.data ?? [])
      .slice(0, MAX_ROUTINES)
      .map((schedule) => ({
        queryKey: scheduleKeys.runs(schedule.id),
        queryFn: async (): Promise<ScheduleRun[]> =>
          (await window.collabute.schedules.listRuns(schedule.id)).runs,
        enabled,
        staleTime: 60_000,
      })),
    combine: combineResults,
  });

  const loading =
    meetingsQuery.isLoading ||
    schedulesQuery.isLoading ||
    trails.loading ||
    runs.loading;

  const receipt = useMemo(() => {
    if (!enabled || !meetingsQuery.data) return null;
    return buildWeeklyReceipt({
      now,
      meetings: meetingsQuery.data.meetings,
      trails: trails.data,
      runs: runs.data.flatMap((list) => list ?? []),
    });
  }, [enabled, meetingsQuery.data, now, trails.data, runs.data]);

  return { receipt, loading };
}
