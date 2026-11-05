import { useCallback, useEffect, useRef, useState } from "react";
import { Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import { Switch } from "@renderer/components/ui/switch";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { cn } from "@renderer/lib/utils";
import {
  parseDictationHistory,
  type DictationHistoryEntry,
} from "@shared/dictation-history";
import {
  systemDictationClash,
  type SystemDictationKey,
} from "@shared/system-dictation-key";
import {
  DEFAULT_DICTATION_SHORTCUT,
  dictationShortcutError,
  dictationShortcutParts,
  isModifierKey,
  modifierFromKey,
  shortcutFromCapture,
  type DictationShortcut,
} from "@shared/dictation-shortcut";
import {
  flowBlockedByDictation,
  flowShortcutLabel,
} from "@shared/flow-shortcut";
import {
  isMacPlatform,
  isVoicePlatform,
  isWindowsMicBlocked,
  voiceKeyPlatform,
} from "@renderer/lib/platform";
import {
  shortcutFailed,
  useVoiceShortcutHealth,
} from "@renderer/hooks/use-voice-shortcut-health";
import { SettingsRow, SettingsSection } from "./settings-ui";
import type { PermissionStatus } from "@shared/types";
import { getIntlLocale, t } from "@renderer/lib/i18n";

/**
 * Shortcut errors are English strings from src/shared and the main process.
 * Known ones are listed so `t()` can translate them; anything else (or an
 * already-translated message) falls through unchanged.
 */
const SHORTCUT_ERRORS = [
  t("That key can't be a dictation shortcut."),
  t(
    "Hold Command, Control, Option, or Shift with that key. A bare letter would type instead of dictating."
  ),
  t("That shortcut belongs to the system. Try another combination."),
  t("That shortcut is already used by another app."),
  t(
    "Hold Ctrl, Alt or Shift with that key. A bare letter would type instead of dictating."
  ),
  t("The Windows key opens Start. Use Ctrl, Alt or Shift instead."),
];
void SHORTCUT_ERRORS;

function formatDictationTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(getIntlLocale(), {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function DictationSettings() {
  const isMac = isMacPlatform();
  // Dictation runs on macOS and Windows; the macOS Dictation clash is Mac-only.
  const voiceOn = isVoicePlatform();
  const keyPlatform = voiceKeyPlatform();
  const [shortcut, setShortcut] = useState<DictationShortcut>(
    DEFAULT_DICTATION_SHORTCUT
  );
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState<DictationHistoryEntry[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [systemKey, setSystemKey] = useState<SystemDictationKey>("unknown");
  const [cleanLive, setCleanLive] = useState(true);
  const [cleanSaving, setCleanSaving] = useState(false);
  const [cleanError, setCleanError] = useState<string | null>(null);
  const copiedTimer = useRef<number | null>(null);
  const [micStatus, setMicStatus] = useState<PermissionStatus | undefined>();
  // Windows: whether the shortcuts actually listen (null on the Mac).
  const health = useVoiceShortcutHealth();

  useEffect(() => {
    if (!voiceOn) return;
    let active = true;
    void window.collabute.ui
      .getPreferences()
      .then((preferences) => {
        if (active) setCleanLive(preferences.dictationCleanLive !== false);
      })
      .catch(() => {
        // Keeps the default until preferences load.
      });
    return () => {
      active = false;
    };
  }, [voiceOn]);

  const changeCleanLive = useCallback(async (next: boolean) => {
    setCleanLive(next);
    setCleanSaving(true);
    setCleanError(null);
    try {
      await window.collabute.ui.setPreferences({ dictationCleanLive: next });
    } catch {
      setCleanLive(!next);
      setCleanError(t("Couldn’t save that. Try again."));
    } finally {
      setCleanSaving(false);
    }
  }, []);

  useEffect(() => {
    if (!voiceOn) return;
    let active = true;
    void window.collabute.dictation.getShortcut().then((stored) => {
      if (active) setShortcut(stored);
    });
    void window.collabute.dictation.getHistory().then((entries) => {
      if (active) setHistory(parseDictationHistory(entries));
    });
    const unsubscribe = window.collabute.dictation.onHistory((entries) => {
      if (active) setHistory(entries);
    });
    return () => {
      active = false;
      unsubscribe();
      if (copiedTimer.current !== null)
        window.clearTimeout(copiedTimer.current);
    };
  }, [voiceOn]);

  // The macOS setting can change while Settings is open, so re-read on focus.
  useEffect(() => {
    if (!isMac) return;
    let active = true;
    const read = () => {
      void window.collabute.dictation.getSystemDictationKey().then((key) => {
        if (active) setSystemKey(key);
      });
    };
    read();
    window.addEventListener("focus", read);
    return () => {
      active = false;
      window.removeEventListener("focus", read);
    };
  }, [isMac]);

  // Windows: say so when its privacy settings block the microphone.
  useEffect(() => {
    if (keyPlatform !== "windows") return;
    let active = true;
    const read = () => {
      void window.collabute.permissions
        .check()
        .then((state) => {
          if (active) setMicStatus(state.microphone);
        })
        .catch(() => {});
    };
    read();
    const unsubscribe = window.collabute.permissions.onChanged((state) => {
      if (active) setMicStatus(state.microphone);
    });
    window.addEventListener("focus", read);
    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener("focus", read);
    };
  }, [keyPlatform]);

  const copyEntry = useCallback(async (entry: DictationHistoryEntry) => {
    await window.collabute.clipboard.writeText(entry.text);
    setCopiedId(entry.id);
    if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
    copiedTimer.current = window.setTimeout(() => setCopiedId(null), 1500);
  }, []);

  const save = useCallback(async (next: DictationShortcut) => {
    setSaving(true);
    setError(null);
    const result = await window.collabute.dictation.setShortcut(next);
    setShortcut(result.shortcut);
    setSaving(false);
    if (!result.success) {
      setError(
        result.error ? t(result.error) : t("That shortcut could not be used.")
      );
      return;
    }
    setCapturing(false);
  }, []);

  useEffect(() => {
    if (!capturing) return;

    void window.collabute.dictation.beginCapture();
    let committed = false;

    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      if (event.key === "Escape") {
        setCapturing(false);
        setError(null);
        return;
      }
      if (isModifierKey(event.key)) return;

      const result = shortcutFromCapture(
        {
          key: event.key,
          metaKey: event.metaKey,
          ctrlKey: event.ctrlKey,
          altKey: event.altKey,
          shiftKey: event.shiftKey,
        },
        keyPlatform
      );
      if ("error" in result) {
        setError(t(result.error));
        return;
      }
      committed = true;
      void save(result.shortcut);
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (committed || !isModifierKey(event.key)) return;
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey)
        return;
      const next: DictationShortcut = {
        kind: "modifier",
        modifier: modifierFromKey(event.key),
      };
      const unusable = dictationShortcutError(next, keyPlatform);
      if (unusable) {
        setError(t(unusable));
        return;
      }
      void save(next);
    };

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      void window.collabute.dictation.endCapture();
    };
  }, [capturing, save, keyPlatform]);

  if (!voiceOn) {
    return (
      <SettingsSection label={t("Dictation")}>
        <SettingsRow
          title={t("Available on Mac")}
          description={t(
            "System-wide dictation into any text field is Mac-only for now."
          )}
        />
      </SettingsSection>
    );
  }

  const keys = dictationShortcutParts(shortcut, keyPlatform);
  // Modifier shortcuts are a double-tap, so show the key twice.
  const shownKeys = shortcut.kind === "modifier" ? [...keys, ...keys] : keys;
  const dictationBroken = shortcutFailed(health, "dictation");
  const flowBroken = shortcutFailed(health, "flow");
  const detail = capturing
    ? t("Press a shortcut. Escape cancels.")
    : dictationBroken
      ? t("Not working right now. See below.")
      : shortcut.kind === "modifier"
        ? t("Double-tap to start talking. Tap once to finish.")
        : t("Press to start talking. Press again to finish.");
  const clash = systemDictationClash(systemKey, shortcut);
  const clashKeys = clash === "dictation" ? shownKeys.join(" ") : "⌘ ⌘";
  const flowBlocked = flowBlockedByDictation(shortcut, keyPlatform);

  return (
    <div className="space-y-10">
      <SettingsSection
        label={t("Shortcut")}
        description={t("Speak into whatever field your cursor is in.")}
      >
        <SettingsRow
          title={t("Start and finish")}
          description={<span role="status">{detail}</span>}
          control={
            <>
              <div
                dir="ltr"
                className="flex gap-1.5"
                aria-label={t("Current shortcut {keys}", {
                  keys: keys.join(" "),
                })}
              >
                {shownKeys.map((key, index) => (
                  <kbd
                    key={`${key}-${index}`}
                    className={cn(
                      "grid h-9 min-w-9 place-items-center rounded-[10px] border border-border bg-foreground/[0.04] px-2 font-mono text-small text-foreground shadow-[inset_0_-1px_0_color-mix(in_srgb,var(--foreground)_8%,transparent)]",
                      capturing && "border-lavender/60 text-lavender"
                    )}
                  >
                    {key}
                  </kbd>
                ))}
              </div>
              <Button
                type="button"
                variant={capturing ? "secondary" : "outline"}
                size="sm"
                className="rounded-full"
                disabled={saving}
                onClick={() => {
                  setError(null);
                  setCapturing((current) => !current);
                }}
              >
                {capturing ? t("Cancel") : t("Change")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="rounded-full text-muted-foreground"
                disabled={saving || capturing}
                onClick={() => {
                  void save(DEFAULT_DICTATION_SHORTCUT);
                }}
              >
                {t("Reset")}
              </Button>
            </>
          }
        >
          {error ? (
            <p className="mt-2 text-small text-destructive" role="alert">
              {error}
            </p>
          ) : null}
        </SettingsRow>
        {dictationBroken && !capturing ? (
          <SettingsRow
            title={t("The dictation shortcut isn’t working")}
            description={
              <span role="alert">
                {shortcut.kind === "modifier"
                  ? t(
                      "Collabute couldn’t start its keyboard listener on this PC, so double-tapping {key} won’t start dictation. Choose a key combination with Change instead, or quit Collabute from the tray icon and open it again.",
                      { key: keys.join(" ") }
                    )
                  : t(
                      "Another app is using {keys}, so it won’t start dictation. Choose a different shortcut with Change.",
                      { keys: keys.join("+") }
                    )}
              </span>
            }
          />
        ) : null}
        {flowBroken && !flowBlocked ? (
          <SettingsRow
            title={t("The Talk to Flow shortcut isn’t working")}
            description={
              <span role="alert">
                {t(
                  "Another app is using {keys}, so pressing it won’t reach Flow. Use the Talk to Flow button on the home screen. To get the shortcut back, close the other app, then quit Collabute from the tray icon and open it again.",
                  { keys: flowShortcutLabel(keyPlatform) }
                )}
              </span>
            }
          />
        ) : null}
        {keyPlatform === "windows" && isWindowsMicBlocked(micStatus) ? (
          <SettingsRow
            title={t("Windows is blocking the microphone")}
            description={
              <span role="alert">
                {t(
                  "Open Windows Settings, go to Privacy & security › Microphone, and turn on Microphone access and Let desktop apps access your microphone. Then come back here."
                )}
              </span>
            }
            control={
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-full"
                onClick={() => {
                  void window.collabute.permissions.request("microphone");
                }}
              >
                {t("Open microphone settings")}
              </Button>
            }
          />
        ) : null}
        {flowBlocked ? (
          <SettingsRow
            title={t("Talk to Flow is off")}
            description={
              keyPlatform === "windows"
                ? t("Flow uses {keys} too. Reset dictation to get it back.", {
                    keys: flowShortcutLabel(keyPlatform),
                  })
                : t(
                    "Flow uses a ⌘ double-tap too. Reset dictation to get it back."
                  )
            }
          />
        ) : null}
        {clash ? (
          <SettingsRow
            title={t("macOS Dictation also starts on {keys}", {
              keys: clashKeys,
            })}
            description={t(
              "Both would start at once. In Keyboard settings, change the Dictation shortcut or turn Dictation off."
            )}
            control={
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-full"
                onClick={() => {
                  void window.collabute.dictation.openKeyboardSettings();
                }}
              >
                {t("Open Keyboard settings")}
              </Button>
            }
          />
        ) : null}
      </SettingsSection>

      <SettingsSection label={t("Clean-up")}>
        <SettingsRow
          title={t("Clean up as I talk")}
          description={
            keyPlatform === "windows"
              ? t(
                  "AI removes filler words and fixes punctuation while you speak, so pasting stays instant. Off: only quick fixes on this PC."
                )
              : t(
                  "AI removes filler words and fixes punctuation while you speak, so pasting stays instant. Off: only quick fixes on this Mac."
                )
          }
          control={
            <Switch
              checked={cleanLive}
              onCheckedChange={(checked) => void changeCleanLive(checked)}
              disabled={cleanSaving}
              aria-label={t("Clean up as I talk")}
            />
          }
        >
          {cleanError ? (
            <p className="mt-2 text-small text-destructive" role="alert">
              {cleanError}
            </p>
          ) : null}
        </SettingsRow>
      </SettingsSection>

      <SettingsSection label={t("Recent")}>
        {history.length === 0 ? (
          <SettingsRow
            title={t("Nothing dictated yet")}
            description={t(
              "What you dictate shows up here for a while, so you can copy it again."
            )}
          />
        ) : (
          history.slice(0, 5).map((entry) => (
            <SettingsRow
              key={entry.id}
              title={
                <span dir="auto" className="line-clamp-2">
                  {entry.text}
                </span>
              }
              description={formatDictationTime(entry.createdAt) || undefined}
              control={
                <button
                  type="button"
                  aria-label={copiedId === entry.id ? t("Copied") : t("Copy")}
                  title={copiedId === entry.id ? t("Copied") : t("Copy")}
                  className="group/copy flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-[color,background-color,transform] duration-200 ease-out hover:bg-foreground/[0.06] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95"
                  onClick={() => {
                    void copyEntry(entry);
                  }}
                >
                  <span className="relative grid size-3.5 place-items-center">
                    <HugeiconsIcon
                      icon={Copy01Icon}
                      className={cn(
                        "col-start-1 row-start-1 size-3.5 transition-all duration-200 ease-out",
                        copiedId === entry.id
                          ? "scale-75 opacity-0"
                          : "scale-100 opacity-100"
                      )}
                    />
                    <HugeiconsIcon
                      icon={Tick02Icon}
                      className={cn(
                        "col-start-1 row-start-1 size-3.5 text-[var(--tone-mint)] transition-all duration-200 ease-out",
                        copiedId === entry.id
                          ? "scale-100 opacity-100"
                          : "scale-75 opacity-0"
                      )}
                    />
                  </span>
                </button>
              }
            />
          ))
        )}
      </SettingsSection>
    </div>
  );
}
