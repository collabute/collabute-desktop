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
import { useComposerVoice } from "@renderer/features/chat/hooks/use-composer-voice";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { DICTATION_EVENTS } from "@renderer/lib/analytics/events";
import { t } from "@renderer/lib/i18n";

const ACTIVE_SPEECH_STATUSES = new Set<SpeechInputState["status"]>([
  "requesting-permission",
  "connecting",
  "listening",
  "finalizing",
]);

interface UseSpeechDictationArgs {
  input: string;
  setInput: (value: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement>;
  meetingRecordingActive: boolean;
}

function audioLevelFromLevels(levels: number[]): number {
  if (levels.length === 0) return 0;
  const latest = levels[levels.length - 1] ?? 0;
  return Math.max(0, Math.min(1, (latest - 0.14) / 0.86));
}

export function useSpeechDictation({
  input,
  setInput,
  textareaRef,
  meetingRecordingActive,
}: UseSpeechDictationArgs) {
  const voice = useComposerVoice();
  const [draftState, setDraftState] = useState<SpeechDraftState | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const previousStatusRef = useRef<SpeechInputState["status"]>("idle");
  const draftStateRef = useRef<SpeechDraftState | null>(null);
  const draftBeforeVoiceRef = useRef("");
  const sessionStartedAtRef = useRef<number | null>(null);

  const speechState = useMemo<SpeechInputState>(() => {
    if (
      voice.error &&
      !voice.isListening &&
      !voice.isStarting &&
      !voice.isFinalizing
    ) {
      return {
        status: "error",
        sessionId: null,
        error: voice.error,
        audioLevel: 0,
        startedAt: sessionStartedAtRef.current,
      };
    }
    if (voice.isStarting) {
      return {
        status: "connecting",
        sessionId: "cloud-voice",
        error: null,
        audioLevel: audioLevelFromLevels(voice.levels),
        startedAt: sessionStartedAtRef.current,
      };
    }
    if (voice.isFinalizing) {
      return {
        status: "finalizing",
        sessionId: "cloud-voice",
        error: null,
        audioLevel: audioLevelFromLevels(voice.levels),
        startedAt: sessionStartedAtRef.current,
      };
    }
    if (voice.isListening) {
      return {
        status: "listening",
        sessionId: "cloud-voice",
        error: null,
        audioLevel: audioLevelFromLevels(voice.levels),
        startedAt: sessionStartedAtRef.current,
      };
    }
    return {
      status: "idle",
      sessionId: null,
      error: null,
      audioLevel: 0,
      startedAt: null,
    };
  }, [
    voice.error,
    voice.isFinalizing,
    voice.isListening,
    voice.isStarting,
    voice.levels,
  ]);

  useEffect(() => {
    draftStateRef.current = draftState;
  }, [draftState]);

  // Paint every streaming transcript update into the draft overlay immediately.
  useEffect(() => {
    if (!draftStateRef.current) return;
    if (!voice.isListening && !voice.isFinalizing && !voice.isStarting) return;

    setDraftState((prev) => {
      if (!prev) return prev;
      return applySpeechInterim(prev, voice.transcript);
    });
  }, [
    voice.isFinalizing,
    voice.isListening,
    voice.isStarting,
    voice.transcript,
  ]);

  useEffect(() => {
    if (!meetingRecordingActive) return;
    if (!ACTIVE_SPEECH_STATUSES.has(speechState.status)) return;
    voice.cancel();
    setDraftState(null);
    draftStateRef.current = null;
    sessionStartedAtRef.current = null;
    setInput(draftBeforeVoiceRef.current);
  }, [meetingRecordingActive, setInput, speechState.status, voice.cancel]);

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
      }
      sessionStartedAtRef.current = null;
    }

    if (wasActive && !isActive && currentStatus === "idle" && draftState) {
      const committedValue =
        draftState.finalText || draftState.interimText
          ? buildSpeechDraftValue(draftState)
          : draftState.originalValue;
      setInput(committedValue);
      setDraftState(null);
      sessionStartedAtRef.current = null;

      requestAnimationFrame(() => {
        const textarea = textareaRef.current;
        if (!textarea) return;
        textarea.focus();
        const cursor = committedValue.length;
        textarea.setSelectionRange(cursor, cursor);
      });
    }

    previousStatusRef.current = currentStatus;
  }, [draftState, setInput, speechState.status, textareaRef]);

  const startSpeechInput = useCallback(async () => {
    if (meetingRecordingActive || voice.isStarting || voice.isListening) {
      return;
    }
    if (!voice.isSupported) {
      return;
    }

    voice.clearError();
    const textarea = textareaRef.current;
    const selectionStart = textarea?.selectionStart ?? input.length;
    const selectionEnd = textarea?.selectionEnd ?? selectionStart;
    const nextDraft = createSpeechDraftState(
      input,
      selectionStart,
      selectionEnd
    );

    draftBeforeVoiceRef.current = input;
    setDraftState(nextDraft);
    draftStateRef.current = nextDraft;
    sessionStartedAtRef.current = Date.now();

    const isRetry = speechState.status === "error";
    trackEvent(DICTATION_EVENTS.STARTED, { isRetry });

    const started = await voice.start();
    if (!started) {
      trackEvent(DICTATION_EVENTS.START_FAILED, {
        code: voice.error ?? "UNKNOWN",
        isRetry,
      });
      setDraftState(null);
      draftStateRef.current = null;
      sessionStartedAtRef.current = null;
      return;
    }

    trackEvent(DICTATION_EVENTS.START_SUCCEEDED, { isRetry });
  }, [
    input,
    meetingRecordingActive,
    speechState.status,
    textareaRef,
    voice.clearError,
    voice.isListening,
    voice.isStarting,
    voice.isSupported,
    voice.start,
    voice.error,
  ]);

  const stopSpeechInput = useCallback(async () => {
    const finalText = await voice.stop();
    const prev = draftStateRef.current;
    if (!prev) {
      sessionStartedAtRef.current = null;
      return;
    }

    const nextDraft = finalText.trim()
      ? applySpeechFinal({ ...prev, interimText: "" }, finalText)
      : { ...prev, interimText: prev.interimText };
    const committedValue = buildSpeechDraftValue(nextDraft);
    setInput(committedValue);
    setDraftState(null);
    draftStateRef.current = null;
    sessionStartedAtRef.current = null;

    requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus();
      const cursor = committedValue.length;
      textarea.setSelectionRange(cursor, cursor);
    });
  }, [setInput, textareaRef, voice.stop]);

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
      return t("Starting dictation...");
    }
    if (speechState.status === "listening") {
      return t("Listening. Press Esc to stop.");
    }
    if (speechState.status === "finalizing") {
      return t("Stopping dictation...");
    }
    if (meetingRecordingActive) {
      return t(
        "Speech input is unavailable while meeting recording is active."
      );
    }
    return null;
  }, [meetingRecordingActive, speechState.error, speechState.status]);

  const syncOverlayScroll = useCallback(() => {
    if (!overlayRef.current || !textareaRef.current) return;
    overlayRef.current.scrollTop = textareaRef.current.scrollTop;
    overlayRef.current.scrollLeft = textareaRef.current.scrollLeft;
  }, [textareaRef]);

  const dismissSpeechError = useCallback(() => {
    voice.clearError();
  }, [voice.clearError]);

  return {
    isSpeechSupported: voice.isSupported,
    speechState,
    displayValue,
    draftState,
    overlayRef,
    readOnly,
    showOverlay,
    isSpeechDisabled: !voice.isSupported || meetingRecordingActive,
    speechDisabledReason: !voice.isSupported
      ? t("Live AI voice input is not supported in this environment.")
      : meetingRecordingActive
        ? t("Speech input is unavailable while meeting recording is active.")
        : undefined,
    speechFeedback,
    onToggleSpeechInput: toggleSpeechInput,
    onDismissSpeechError: dismissSpeechError,
    onSyncOverlayScroll: syncOverlayScroll,
  };
}
