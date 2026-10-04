import type { MeetingPrepReport } from "@shared/types";

/** Matches the meeting-service `BRIEFING_LEAD_WINDOW_MINUTES` default. */
export const PREP_LEAD_WINDOW_MINUTES = 15;

export type PrepSlotState =
  | { kind: "hidden" }
  | { kind: "ready"; report: MeetingPrepReport }
  | { kind: "scheduled"; calendarEventId: string }
  | { kind: "not-ready"; calendarEventId: string }
  | { kind: "generating" }
  | { kind: "failed"; calendarEventId: string; message: string };

export interface PrepSlotInput {
  report: MeetingPrepReport | null | undefined;
  isLoading: boolean;
  isPreparing: boolean;
  prepareError: string | null;
  calendarEventId: string | null;
  isUpcoming: boolean;
  startAt: string | null;
  now: number;
}

export function resolvePrepSlotState(input: PrepSlotInput): PrepSlotState {
  if (input.report) return { kind: "ready", report: input.report };
  if (input.isLoading || !input.isUpcoming || !input.calendarEventId) {
    return { kind: "hidden" };
  }

  const { calendarEventId } = input;
  if (input.isPreparing) return { kind: "generating" };
  if (input.prepareError) {
    return { kind: "failed", calendarEventId, message: input.prepareError };
  }

  const startMs = input.startAt ? Date.parse(input.startAt) : Number.NaN;
  const leadMs = PREP_LEAD_WINDOW_MINUTES * 60 * 1000;
  if (Number.isFinite(startMs) && startMs - input.now > leadMs) {
    return { kind: "scheduled", calendarEventId };
  }
  return { kind: "not-ready", calendarEventId };
}
