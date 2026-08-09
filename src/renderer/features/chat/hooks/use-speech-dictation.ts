import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import type { SpeechInputState } from "@shared/types";
import {
  applySpeechFinal,
  applySpeechInterim,
  buildSpeechDraftValue,
  createSpeechDraftState,
  type SpeechDraftState,
} from "@renderer/features/chat/components/enhanced-input/speech-dictation-state";
import { isMacPlatform } from "@renderer/lib/platform";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { DICTATION_EVENTS } from "@renderer/lib/analytics/events";

const ACTIVE_SPEECH_STATUSES = new Set<SpeechInputState["status"]>([
  "requesting-permission",
  "connecting",
  "listening",
  "finalizing",
]);

const IDLE_SPEECH_STATE: SpeechInputState = {
  status: "idle",
  sessionId: null,
  error: null,
  audioLevel: 0,
  startedAt: null,
};

interface UseSpeechDictationArgs {
  input: string;
  setInput: (value: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement>;
  meetingRecordingActive: boolean;
}

export function useSpeechDictation({
  input,
  setInput,
  textareaRef,
  meetingRecordingActive,
}: UseSpeechDictationArgs) {
  const speechSupported = isMacPlatform();
  const [speechState, setSpeechState] =
    useState<SpeechInputState>(IDLE_SPEECH_STATE);
  const [draftState, setDraftState] = useState<SpeechDraftState | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const activeSessionIdRef = useRef<string | null>(null);
  const previousStatusRef = useRef<SpeechInputState["status"]>("idle");
  const finalEventIdsRef = useRef<Set<string>>(new Set());
  const draftStateRef = useRef<SpeechDraftState | null>(null);

  useEffect(() => {
    let mounted = true;

    void window.collabute.speechInput
      .getState()
      .then((state) => {
        if (mounted) {
          setSpeechState(state);
          activeSessionIdRef.current = state.sessionId;
        }
      })
      .catch(() => {
        if (mounted) {
          setSpeechState(IDLE_SPEECH_STATE);
        }
      });

    const unsubState = window.collabute.speechInput.onStateChanged((state) => {
      if (!mounted) return;
      setSpeechState(state);
      activeSessionIdRef.current = state.sessionId;
    });

    const unsubTranscript = window.collabute.speechInput.onTranscript(
      (event) => {
        const activeSessionId = activeSessionIdRef.current;
        if (activeSessionId && event.sessionId !== activeSessionId) {
          return;
        }

        if (!draftStateRef.current) {
          return;
        }

        setDraftState((prev) => {
          if (!prev) return prev;
          if (event.isFinal) {
            if (finalEventIdsRef.current.has(event.id)) {
              return prev;
            }
            finalEventIdsRef.current.add(event.id);
            return applySpeechFinal(prev, event.text);
          }
          return applySpeechInterim(prev, event.text);
        });
      }
    );

    return () => {
      mounted = false;
      unsubState();
      unsubTranscript();
    };
  }, []);

  useEffect(() => {
    draftStateRef.current = draftState;
  }, [draftState]);

  useEffect(() => {
    const previousStatus = previousStatusRef.current;
    const currentStatus = speechState.status;
    const wasActive = ACTIVE_SPEECH_STATUSES.has(previousStatus);
    const isActive = ACTIVE_SPEECH_STATUSES.has(currentStatus);

    if (currentStatus === "error") {
      if (draftState) {
        const fallbackValue =
          draftState.finalText || draftState.interimText
            ? buildSpeechDraftValue(draftState)
            : draftState.originalValue;
        setInput(fallbackValue);
        setDraftState(null);
        finalEventIdsRef.current.clear();
      }
    }

    if (wasActive && !isActive && currentStatus === "idle" && draftState) {
      const committedValue =
        draftState.finalText || draftState.interimText
          ? buildSpeechDraftValue(draftState)
          : draftState.originalValue;
      setInput(committedValue);
      setDraftState(null);
      finalEventIdsRef.current.clear();

      requestAnimationFrame(() => {
        const textarea = textareaRef.current;
        if (!textarea) return;
        textarea.focus();
        const cursor = committedValue.length;
        textarea.setSelectionRange(cursor, cursor);
      });
    }

    previousStatusRef.current = currentStatus;
  }, [draftState, setInput, speechState, textareaRef]);

  const startSpeechInput = useCallback(async () => {
    if (meetingRecordingActive || speechState.status === "connecting") {
      return;
    }
    if (!speechSupported) {
      return;
    }

    const textarea = textareaRef.current;
    const selectionStart = textarea?.selectionStart ?? input.length;
    const selectionEnd = textarea?.selectionEnd ?? selectionStart;
    const nextDraft = createSpeechDraftState(
      input,
      selectionStart,
      selectionEnd
    );

    setDraftState(nextDraft);
    draftStateRef.current = nextDraft;
    finalEventIdsRef.current.clear();

    const isRetry = speechState.status === "error";
    trackEvent(DICTATION_EVENTS.STARTED, { isRetry });

    const result = await window.collabute.speechInput.start();
    if (!result.success) {
      trackEvent(DICTATION_EVENTS.START_FAILED, {
        code: result.code ?? "UNKNOWN",
        isRetry,
      });
      setDraftState(null);
      draftStateRef.current = null;
      return;
    }

    trackEvent(DICTATION_EVENTS.START_SUCCEEDED, { isRetry });
    activeSessionIdRef.current = result.sessionId ?? null;
  }, [input, meetingRecordingActive, speechState.status, speechSupported, textareaRef]);

  const stopSpeechInput = useCallback(async () => {
    await window.collabute.speechInput.stop();
  }, []);

  const toggleSpeechInput = useCallback(async () => {
    if (ACTIVE_SPEECH_STATUSES.has(speechState.status)) {
      await stopSpeechInput();
      return;
    }

    await startSpeechInput();
  }, [speechState.status, startSpeechInput, stopSpeechInput]);

  const displayValue = useMemo(() => {
    if (!draftState) return input;
    return buildSpeechDraftValue(draftState);
  }, [draftState, input]);

  const readOnly = ACTIVE_SPEECH_STATUSES.has(speechState.status);
  const showOverlay = draftState !== null;
  const speechFeedback = useMemo(() => {
    if (speechState.status === "error") {
      return speechState.error;
    }
    if (speechState.status === "connecting") {
      return "Starting dictation...";
    }
    if (speechState.status === "listening") {
      return "Listening. Press Esc to stop.";
    }
    if (speechState.status === "finalizing") {
      return "Stopping dictation...";
    }
    if (speechState.status === "requesting-permission") {
      return "Waiting for microphone permission...";
    }
    if (meetingRecordingActive) {
      return "Speech input is unavailable while meeting recording is active.";
    }
    return null;
  }, [meetingRecordingActive, speechState.error, speechState.status]);

  const syncOverlayScroll = useCallback(() => {
    if (!overlayRef.current || !textareaRef.current) return;
    overlayRef.current.scrollTop = textareaRef.current.scrollTop;
    overlayRef.current.scrollLeft = textareaRef.current.scrollLeft;
  }, [textareaRef]);

  return {
    isSpeechSupported: speechSupported,
    speechState,
    displayValue,
    draftState,
    overlayRef,
    readOnly,
    showOverlay,
    isSpeechDisabled: !speechSupported || meetingRecordingActive,
    speechDisabledReason: !speechSupported
      ? "Dictation is currently available on macOS only."
      : meetingRecordingActive
        ? "Speech input is unavailable while meeting recording is active."
        : undefined,
    speechFeedback,
    onToggleSpeechInput: toggleSpeechInput,
    onDismissSpeechError: stopSpeechInput,
    onSyncOverlayScroll: syncOverlayScroll,
  };
}
