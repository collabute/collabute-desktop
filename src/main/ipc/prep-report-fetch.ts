import type { MeetingPrepReport } from "../../shared/types";

export function readPrepReportResponse(
  responseOk: boolean,
  status: number,
  body: { report?: MeetingPrepReport | null }
): MeetingPrepReport | null {
  if (!responseOk) {
    throw new Error(`Prep report fetch failed: ${status}`);
  }

  return body.report ?? null;
}
