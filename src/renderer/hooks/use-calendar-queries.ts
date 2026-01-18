import { useQuery } from "@tanstack/react-query";
import { calendarKeys } from "./query-keys";
import type { CalendarEvent } from "../../shared/types";

/**
 * Fetch upcoming calendar events with stale-while-revalidate
 * @param hoursAhead - Number of hours to look ahead (default: 24)
 */
export function useCalendarEvents(hoursAhead = 24) {
  return useQuery({
    queryKey: calendarKeys.events(hoursAhead),
    queryFn: () => window.collabute.calendar.getEvents(hoursAhead),
    staleTime: 1 * 60 * 1000, // 1 minute
    gcTime: 5 * 60 * 1000, // 5 minutes
    // Refresh every 5 minutes in background
    refetchInterval: 5 * 60 * 1000,
  });
}
