import { useQuery } from "@tanstack/react-query";
import { calendarKeys } from "./query-keys";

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
    // Keep near-term agenda fresher while the app is active.
    refetchInterval: () =>
      typeof document !== "undefined" && document.visibilityState === "visible"
        ? 60 * 1000
        : 5 * 60 * 1000,
    refetchIntervalInBackground: false,
  });
}
