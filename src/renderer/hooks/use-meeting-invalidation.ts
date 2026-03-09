import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { meetingKeys } from "./query-keys";
import type { MeetingDetail } from "../../shared/types";

/**
 * Keeps meeting queries fresh across recording, transcript, and reconnect events.
 */
export function useMeetingInvalidation() {
  const queryClient = useQueryClient();
  const prevRecordingStatus = useRef<string | null>(null);
  const prevMeetingId = useRef<string | null>(null);
  const wasOnline = useRef<boolean | null>(null);

  useEffect(() => {
    const invalidateMeetingLists = (source: string) => {
      console.log("[Meetings] Invalidating list queries:", source);
      queryClient.invalidateQueries({ queryKey: meetingKeys.lists() });
    };

    const unsubRecording = window.collabute.recording.onStateChanged((state) => {
      const previousStatus = prevRecordingStatus.current;
      const stoppedMeetingId = prevMeetingId.current;

      prevRecordingStatus.current = state.status;
      prevMeetingId.current = state.meetingId;

      if (
        (previousStatus === "recording" || previousStatus === "stopping") &&
        state.status === "idle"
      ) {
        invalidateMeetingLists("recording_stopped");

        const meetingId = stoppedMeetingId ?? state.meetingId;
        if (meetingId) {
          queryClient.setQueryData<MeetingDetail>(
            meetingKeys.detail(meetingId),
            (prev) => (prev ? { ...prev, status: "PROCESSING" } : prev)
          );
          queryClient.invalidateQueries({
            queryKey: meetingKeys.detail(meetingId),
          });
        }
      }
    });

    const unsubTranscript = window.collabute.transcription.onComplete(
      (completedMeetingId) => {
        queryClient.invalidateQueries({
          queryKey: meetingKeys.detail(completedMeetingId),
        });
        queryClient.invalidateQueries({
          queryKey: meetingKeys.transcript(completedMeetingId),
        });
        invalidateMeetingLists("transcription_complete");
      }
    );

    const unsubNetwork = window.collabute.network.onStatusChange((isOnline) => {
      const previous = wasOnline.current;
      wasOnline.current = isOnline;

      if (previous === false && isOnline) {
        invalidateMeetingLists("network_reconnected");
      }
    });

    return () => {
      unsubRecording();
      unsubTranscript();
      unsubNetwork();
    };
  }, [queryClient]);
}
