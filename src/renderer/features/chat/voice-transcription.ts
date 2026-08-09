export const VOICE_TRANSCRIPTION_MODEL =
  "openai/gpt-realtime-whisper" as const;
export const VOICE_TRANSCRIPTION_SAMPLE_RATE = 24_000;
export const VOICE_TRANSCRIPTION_TOKEN_PATH = "/api/ai/voice-token";

interface CompletedVoiceTranscriptRecoveryOptions {
  completionRequested: boolean;
  error: unknown;
  transcript: string;
}

export function canRecoverCompletedVoiceTranscript({
  completionRequested,
  error,
  transcript,
}: CompletedVoiceTranscriptRecoveryOptions): boolean {
  if (!completionRequested || !transcript.trim() || !(error instanceof Error)) {
    return false;
  }

  return (
    error.message.includes(
      "transcription stream closed before a finish part was received"
    ) || error.message === "No transcript generated."
  );
}

export interface VoiceTranscriptionTokenResponse {
  token: string;
  url: string;
  model: typeof VOICE_TRANSCRIPTION_MODEL;
  expiresAt?: number;
}

export function prefetchVoiceTranscriptionSdk(): void {
  void Promise.all([import("@ai-sdk/gateway"), import("ai")]);
}
