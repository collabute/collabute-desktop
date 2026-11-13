import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { meetingKeys } from "@renderer/hooks/query-keys";
import {
  applyLiveSpeakerNames,
  cacheLiveTranscriptSegment,
} from "@renderer/features/meetings/lib/live-transcript-cache";
import type { MeetingDetail } from "@shared/types";

/**
 * Listens to app events and invalidates relevant caches
 * - Recording stops → invalidate meeting list
 * - Transcript ready → invalidate detail, transcript, and list
 * - Overview completes → invalidate detail, transcript, and list
 */
export function useMeetingInvalidation() {
  const queryClient = useQueryClient();
  const prevRecordingStatus = useRef<string | null>(null);
  const prevMeetingId = useRef<string | null>(null);

  useEffect(() => {
    // Track recording state changes
    const unsubRecording = window.collabute.recording.onStateChanged(
      (state) => {
        const previousStatus = prevRecordingStatus.current;
        const stoppedMeetingId = prevMeetingId.current;

        prevRecordingStatus.current = state.status;
        prevMeetingId.current = state.meetingId;

        // When recording stops, invalidate meeting list + detail to show PROCESSING state
        if (
          (previousStatus === "recording" || previousStatus === "stopping") &&
          state.status === "idle"
        ) {
          queryClient.invalidateQueries({ queryKey: meetingKeys.lists() });

          // Use stoppedMeetingId (captured before state cleared) — state.meetingId may already be null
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
      }
    );

    // Capture live transcript events above the route-level MeetingDetail so
    // leaving the meeting does not stop collection or discard earlier speech.
    const unsubTranscriptUpdate = window.collabute.transcription.onUpdate(
      (segment) => cacheLiveTranscriptSegment(queryClient, segment)
    );
    let speakerNamesArrived = false;
    let disposed = false;
    const unsubSpeakerNames = window.collabute.transcription.onSpeakerNames(
      (event) => {
        speakerNamesArrived = true;
        applyLiveSpeakerNames(queryClient, event);
      }
    );
    // A reload mid-meeting starts with no names; the main process kept the
    // latest map. An event that lands first is newer, so it wins.
    void window.collabute.transcription
      .getSpeakerNames()
      .then((event) => {
        if (event && !speakerNamesArrived && !disposed) {
          applyLiveSpeakerNames(queryClient, event);
        }
      })
      .catch(() => undefined);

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

    const unsubStatus = window.collabute.transcription.onMeetingStatusChanged(
      (event) => {
        if (event.newStatus === "TRANSCRIPT_READY") {
          queryClient.setQueryData<MeetingDetail>(
            meetingKeys.detail(event.meetingId),
            (prev) =>
              prev
                ? {
                    ...prev,
                    status: "TRANSCRIPT_READY",
                    hasTranscription: true,
                    title: event.title ?? prev.title,
                  }
                : prev
          );
          queryClient.invalidateQueries({
            queryKey: meetingKeys.transcript(event.meetingId),
          });
        }

        if (event.newStatus === "COMPLETED") {
          queryClient.setQueryData<MeetingDetail>(
            meetingKeys.detail(event.meetingId),
            (prev) =>
              prev
                ? {
                    ...prev,
                    status: "COMPLETED",
                    title: event.title ?? prev.title,
                  }
                : prev
          );
        }

        queryClient.invalidateQueries({
          queryKey: meetingKeys.detail(event.meetingId),
        });
        queryClient.invalidateQueries({ queryKey: meetingKeys.lists() });
      }
    );

    const unsubOverviewCompleted = window.collabute.meetingOverview.onCompleted(
      (event) => {
        queryClient.setQueryData<MeetingDetail>(
          meetingKeys.detail(event.meetingId),
          (prev) =>
            prev
              ? {
                  ...prev,
                  brief: event.brief,
                  status: "COMPLETED",
                  title: event.title || prev.title,
                }
              : prev
        );
        queryClient.invalidateQueries({
          queryKey: meetingKeys.detail(event.meetingId),
        });
        queryClient.invalidateQueries({
          queryKey: meetingKeys.transcript(event.meetingId),
        });
        queryClient.invalidateQueries({ queryKey: meetingKeys.lists() });
      }
    );

    return () => {
      disposed = true;
      unsubRecording();
      unsubTranscriptUpdate();
      unsubSpeakerNames();
      unsubTranscript();
      unsubStatus();
      unsubOverviewCompleted();
    };
  }, [queryClient]);
}
