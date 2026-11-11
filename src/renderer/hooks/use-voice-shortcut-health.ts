import { useEffect, useState } from "react";
import type { VoiceShortcutHealth } from "@shared/voice-shortcut-health";
import { isWindowsPlatform } from "@renderer/lib/platform";

/**
 * Windows: whether dictation's and Flow's shortcuts are actually listening,
 * so screens never say "Press …" or "Double-tap …" for a key that does
 * nothing. Null on the Mac (its own Accessibility flow covers this) and
 * until the first answer arrives.
 */
export function useVoiceShortcutHealth(): VoiceShortcutHealth | null {
  const windows = isWindowsPlatform();
  const [health, setHealth] = useState<VoiceShortcutHealth | null>(null);

  useEffect(() => {
    if (!windows) return;
    const api = window.collabute?.dictation;
    if (!api?.getShortcutHealth || !api.onShortcutHealth) return;
    let active = true;
    void api
      .getShortcutHealth()
      .then((next) => {
        if (active) setHealth(next);
      })
      .catch(() => {});
    const unsubscribe = api.onShortcutHealth((next) => {
      if (active) setHealth(next);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [windows]);

  return health;
}

/** The shortcut couldn't be set up: don't tell the user to press it. */
export function shortcutFailed(
  health: VoiceShortcutHealth | null,
  which: keyof VoiceShortcutHealth
): boolean {
  return health?.[which] === "failed";
}
