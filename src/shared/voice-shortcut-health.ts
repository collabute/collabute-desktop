/**
 * Whether dictation's and Flow's shortcuts are actually listening, so the UI
 * never says "Press …" or "Double-tap …" for a key that does nothing.
 *
 * - "ok": listening.
 * - "pending": still starting (the keyboard hook hasn't said it's ready).
 * - "failed": it couldn't be set up (the hook didn't load, or another app
 *   has the key combination).
 * - "off": not in use on purpose (Flow while signed out, or when dictation
 *   took Flow's gesture).
 */
export type VoiceKeyHealth = "ok" | "pending" | "failed" | "off";

export interface VoiceShortcutHealth {
  dictation: VoiceKeyHealth;
  flow: VoiceKeyHealth;
}

export const UNKNOWN_VOICE_SHORTCUT_HEALTH: VoiceShortcutHealth = {
  dictation: "pending",
  flow: "pending",
};

const KEY_HEALTH = new Set<VoiceKeyHealth>(["ok", "pending", "failed", "off"]);

function keyHealth(value: unknown): VoiceKeyHealth {
  return typeof value === "string" && KEY_HEALTH.has(value as VoiceKeyHealth)
    ? (value as VoiceKeyHealth)
    : "pending";
}

export function parseVoiceShortcutHealth(value: unknown): VoiceShortcutHealth {
  const record =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};
  return {
    dictation: keyHealth(record.dictation),
    flow: keyHealth(record.flow),
  };
}

export function voiceShortcutHealthEqual(
  left: VoiceShortcutHealth,
  right: VoiceShortcutHealth
): boolean {
  return left.dictation === right.dictation && left.flow === right.flow;
}
