import { useSyncExternalStore } from "react";
import {
  getLiveRecordingElapsedSeconds,
  subscribeLiveRecordingElapsed,
} from "@renderer/features/recording/lib/live-recording-state";

/**
 * Live elapsed seconds of the current recording, updated every second.
 *
 * App's `recording` object only changes on real transitions, so its
 * `elapsedSeconds` can be stale. Use this in the small component that shows
 * the timer so only that component re-renders each tick. `fallback` is used
 * before the first state has been published.
 */
export function useLiveElapsedSeconds(fallback = 0): number {
  const live = useSyncExternalStore(
    subscribeLiveRecordingElapsed,
    getLiveRecordingElapsedSeconds,
    getLiveRecordingElapsedSeconds
  );
  return live ?? fallback;
}
