import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { meetingKeys } from "./query-keys";

/**
 * Listens to app events and invalidates relevant caches
 * - Recording stops → invalidate meeting list
 * - Transcript completes → invalidate detail, transcript, and list
 */
export function useMeetingInvalidation() {
  const queryClient = useQueryClient();
  const prevRecordingStatus = useRef<string | null>(null);

  useEffect(() => {
    // Track recording state changes
    const unsubRecording = window.collabute.recording.onStateChanged((state) => {
      const previousStatus = prevRecordingStatus.current;
      prevRecordingStatus.current = state.status;

      // When recording stops, invalidate meeting list to show new meeting
      if (
        (previousStatus === "recording" || previousStatus === "stopping") &&
        state.status === "idle"
      ) {
        queryClient.invalidateQueries({ queryKey: meetingKeys.lists() });
      }
    });

    // Listen for transcript completion
    const unsubTranscript = window.collabute.transcription.onComplete(
      (completedMeetingId, _title) => {
        // Invalidate the specific meeting's data
        queryClient.invalidateQueries({
          queryKey: meetingKeys.detail(completedMeetingId),
        });
        queryClient.invalidateQueries({
          queryKey: meetingKeys.transcript(completedMeetingId),
        });
        // Also refresh lists since meeting status may have changed
        queryClient.invalidateQueries({ queryKey: meetingKeys.lists() });
      }
    );

    return () => {
      unsubRecording();
      unsubTranscript();
    };
  }, [queryClient]);
}
