import { useEffect, useState } from "react";
import { isRecordingActive } from "@shared/lib/is-recording-active";

/** Whether a recording is in progress (including starting, paused, and processing). */
export function useIsRecording(): boolean {
  const [isRecording, setIsRecording] = useState(false);

  useEffect(() => {
    let isMounted = true;

    window.collabute.recording
      .getState()
      .then((state) => {
        if (isMounted) setIsRecording(isRecordingActive(state.status));
      })
      .catch(() => {});

    const unsubscribe = window.collabute.recording.onStateChanged((state) => {
      if (isMounted) setIsRecording(isRecordingActive(state.status));
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  return isRecording;
}
