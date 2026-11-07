import type { AppLanguage } from "@shared/i18n/languages";
import { normalizeVoiceLanguage, resolveVoiceLanguage } from "@shared/types";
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
  model: string;
  expiresAt?: number;
}

export function prefetchVoiceTranscriptionSdk(): void {
  void Promise.all([import("@ai-sdk/gateway"), import("ai")]);
}

/** Appends what a reconnected stream heard to what the dropped one heard. */
export function joinTranscript(before: string, after: string): string {
  return [before.trim(), after.trim()].filter(Boolean).join(" ");
}

/**
 * A stream error worth reconnecting for: the provider dropped the stream.
 * Not when signed out, out of quota or rate limited; a new stream would fail
 * the same way.
 */
export function isRecoverableStreamError(error: unknown): boolean {
  if (error instanceof DOMException && error.name === "AbortError")
    return false;
  const message =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === "string"
        ? error
        : JSON.stringify(error ?? "");
  return !/AUTHENTICATION|UNAUTHORIZED|FORBIDDEN|RATE_LIMIT|QUOTA|401|403|429/i.test(
    message
  );
}

/** The stream ended without any text: the user said nothing (more). */
export function isNoTranscriptError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.name === "AI_NoTranscriptGeneratedError" ||
    /no transcript generated/i.test(error.message)
  );
}

/**
 * Speech-model options for the user's voice language (AI Gateway
 * `azure.language`). Setting it is a lock, not a hint: MAI-Transcribe then
 * writes every language as that one. So it's only sent when the user picked
 * a language in Settings; otherwise the model auto-detects, per utterance.
 */
export function transcriptionLanguageOptions(
  language: string | undefined
): { azure: { language: string } } | undefined {
  return language ? { azure: { language } } : undefined;
}

/**
 * The language to lock the speech model to: only one the user picked in
 * Settings. Undefined (the default) lets the model detect the language, so
 * people who switch between languages are transcribed in each of them.
 */
export async function speechLanguage(): Promise<AppLanguage | undefined> {
  try {
    const preferences = await window.collabute.ui.getPreferences();
    return resolveVoiceLanguage(normalizeVoiceLanguage(preferences.voiceLanguage));
  } catch {
    return undefined;
  }
}
