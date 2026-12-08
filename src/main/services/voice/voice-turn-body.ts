import { getMainLanguage } from "../../i18n";
import {
  MAC_CLIENT_CAPABILITY,
  macControlAvailable,
  type MacClientCapability,
} from "../mac-control/availability";
import type { VoiceTurnContext } from "../../../shared/voice-agent";

export interface VoiceTurnInput {
  transcript: string;
  conversationId?: string;
  context?: VoiceTurnContext;
  /**
   * Length of the user's spoken audio for this turn; Obvee minutes are
   * metered from it. 0 for turns with no new audio (retries, Flow Live).
   */
  audioDurationMs: number;
  /** This app can draw surfaces; without it the server sends none. */
  surfaces?: boolean;
  /**
   * A live voice session speaks the early `answer` itself, so the server
   * skips condensing a spoken line for it. Older servers ignore it.
   */
  live?: boolean;
}

/** The languages the server writes its own words in (surfaces, buttons). */
type VoiceTurnLanguage = "en" | "fa" | "ar";
const VOICE_TURN_LANGUAGES: readonly string[] = ["en", "fa", "ar"] satisfies VoiceTurnLanguage[];

/** The app's language as the server knows it, or undefined for any other. */
export function voiceTurnLanguage(language: string): VoiceTurnLanguage | undefined {
  return VOICE_TURN_LANGUAGES.includes(language)
    ? (language as VoiceTurnLanguage)
    : undefined;
}

/**
 * The voice-turn request body. `language` is the app's, so what the server
 * writes itself comes back in it; servers that don't know it ignore it.
 * `clientCapabilities.mac` tells the server Flow can use this Mac's apps
 * (macOS with the notch helper running); without it Flow gets no Mac tools.
 */
export function voiceTurnBody(
  input: VoiceTurnInput,
  appLanguage: string = getMainLanguage(),
  mac: boolean = macControlAvailable()
): VoiceTurnInput & {
  language?: VoiceTurnLanguage;
  clientCapabilities?: { mac: MacClientCapability };
} {
  const language = voiceTurnLanguage(appLanguage);
  return {
    ...input,
    audioDurationMs: Math.max(0, Math.round(input.audioDurationMs)),
    ...(language ? { language } : {}),
    ...(mac ? { clientCapabilities: { mac: MAC_CLIENT_CAPABILITY } } : {}),
  };
}
