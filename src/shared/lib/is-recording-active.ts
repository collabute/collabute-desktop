import type { RecordingStatus } from "../types";

/** A recording that restarting the app would interrupt or lose. */
export function isRecordingActive(status: RecordingStatus): boolean {
  return status !== "idle";
}
