/** What the native notch HUD shows. Mirrors NotchState in native/CollabuteNotch. */
export type NotchHudState =
  | { kind: "idle" }
  | { kind: "dictating"; caption?: string }
  | { kind: "finishing"; caption?: string }
  | { kind: "agentListening"; transcript?: string }
  | { kind: "working"; status?: string }
  | { kind: "speaking"; title?: string; detail?: string }
  | {
      kind: "notice";
      title: string;
      detail?: string;
      tone?: "info" | "success" | "error";
    };

/** Live dictation state the overlay renderer reports to the main process. */
export type DictationHudUpdate =
  | { type: "phase"; phase: "listening" | "finishing"; caption: string }
  | { type: "level"; value: number }
  | { type: "error"; message: string };

/** The last few words, for a one-line caption under the notch. */
export function captionTail(text: string, words = 8): string {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= words) return parts.join(" ");
  return `…${parts.slice(-words).join(" ")}`;
}
