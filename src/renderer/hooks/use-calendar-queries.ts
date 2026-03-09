import { useQuery } from "@tanstack/react-query";
import { calendarKeys } from "./query-keys";

async function syncCalendar(): Promise<void> {

  const result = await window.collabute.calendar.sync();
  if (!result.success) {
    throw new Error(result.error ?? "Unable to sync calendar.");
  }

}

/**
 * Fetch upcoming calendar events with stale-while-revalidate
 * @param hoursAhead - Number of hours to look ahead (default: 24)
 */
export function useCalendarEvents(hoursAhead = 24) {
  return useQuery({
    queryKey: calendarKeys.events(hoursAhead),
    queryFn: async () => {
      try {
        await syncCalendar();
      } catch (error) {
        console.warn("[Calendar] Sync before fetch failed:", error);
      }
      return window.collabute.calendar.getEvents(hoursAhead);
    },
    staleTime: 1 * 60 * 1000, // 1 minute
    gcTime: 5 * 60 * 1000, // 5 minutes
    // Refresh every 5 minutes in background
    refetchInterval: 5 * 60 * 1000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}
