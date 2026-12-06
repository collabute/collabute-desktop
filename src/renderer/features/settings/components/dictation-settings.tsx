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
  DEFAULT_AGENT_SHORTCUT,
  DEFAULT_DICTATION_SHORTCUT,
  dictationShortcutParts,
  dictationShortcutsMatch,
  type DictationShortcut,
} from "@shared/dictation-shortcut";
import { DEFAULT_TRANSFORM_SHORTCUT } from "@shared/dictation-transforms";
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
import { ShortcutSettingRow, shownShortcutKeys } from "./shortcut-setting-row";
import { DictationMicSettings } from "./dictation-mic-settings";
import { FlowMilestonesSetting } from "./flow-milestones-setting";
import type { PermissionStatus } from "@shared/types";
import { getIntlLocale, t } from "@renderer/lib/i18n";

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

/** Recent lists what can be copied; failed takes stay on the Dictation page. */
function withText(entries: DictationHistoryEntry[]): DictationHistoryEntry[] {
  return entries.filter((entry) => entry.text);
}

export function DictationSettings() {
  const isMac = isMacPlatform();
  // Dictation runs on macOS and Windows; the macOS Dictation clash is Mac-only.
  const voiceOn = isVoicePlatform();
  const keyPlatform = voiceKeyPlatform();
  const [shortcut, setShortcut] = useState<DictationShortcut>(
    DEFAULT_DICTATION_SHORTCUT
  );
  const [agentShortcut, setAgentShortcut] = useState<DictationShortcut>(
    DEFAULT_AGENT_SHORTCUT
  );
  const [transformShortcut, setTransformShortcut] = useState<DictationShortcut>(
    DEFAULT_TRANSFORM_SHORTCUT
  );
  const [transformTaken, setTransformTaken] = useState(false);
  const [history, setHistory] = useState<DictationHistoryEntry[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [systemKey, setSystemKey] = useState<SystemDictationKey>("unknown");
  const [cleanLive, setCleanLive] = useState(true);
  const [cleanSaving, setCleanSaving] = useState(false);
  const [cleanError, setCleanError] = useState<string | null>(null);
  const [learn, setLearn] = useState(true);
  const [learnSaving, setLearnSaving] = useState(false);
  const [learnError, setLearnError] = useState<string | null>(null);
  const [hold, setHold] = useState(false);
  const [holdSaving, setHoldSaving] = useState(false);
  const [holdError, setHoldError] = useState<string | null>(null);
  const [keepAudio, setKeepAudio] = useState(true);
  const [keepAudioSaving, setKeepAudioSaving] = useState(false);
  const [keepAudioError, setKeepAudioError] = useState<string | null>(null);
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
        if (!active) return;
        setCleanLive(preferences.dictationCleanLive !== false);
        setLearn(preferences.dictationLearn !== false);
        setHold(preferences.dictationHoldToTalk === true);
        setKeepAudio(preferences.dictationKeepAudio !== false);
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

  const changeLearn = useCallback(async (next: boolean) => {
    setLearn(next);
    setLearnSaving(true);
    setLearnError(null);
    try {
      await window.collabute.ui.setPreferences({ dictationLearn: next });
    } catch {
      setLearn(!next);
      setLearnError(t("Couldn’t save that. Try again."));
    } finally {
      setLearnSaving(false);
    }
  }, []);

  const changeHold = useCallback(async (next: boolean) => {
    setHold(next);
    setHoldSaving(true);
    setHoldError(null);
    try {
      await window.collabute.ui.setPreferences({ dictationHoldToTalk: next });
    } catch {
      setHold(!next);
      setHoldError(t("Couldn’t save that. Try again."));
    } finally {
      setHoldSaving(false);
    }
  }, []);

  const changeKeepAudio = useCallback(async (next: boolean) => {
    setKeepAudio(next);
    setKeepAudioSaving(true);
    setKeepAudioError(null);
    try {
      await window.collabute.ui.setPreferences({ dictationKeepAudio: next });
    } catch {
      setKeepAudio(!next);
      setKeepAudioError(t("Couldn’t save that. Try again."));
    } finally {
      setKeepAudioSaving(false);
    }
  }, []);

  useEffect(() => {
    if (!voiceOn) return;
    let active = true;
    void window.collabute.dictation.getShortcut().then((stored) => {
      if (active) setShortcut(stored);
    });
    void window.collabute.dictation
      .getAgentShortcut()
      .then((stored) => {
        if (active) setAgentShortcut(stored);
      })
      .catch(() => {
        // Keeps the default until it loads.
      });
    void window.collabute.dictation
      .getTransforms()
      .then((settings) => {
        if (active) setTransformShortcut(settings.shortcut);
      })
      .catch(() => {
        // Keeps the default until it loads.
      });
    void window.collabute.dictation
      .getTransformShortcutStatus()
      .then((status) => {
        if (active) setTransformTaken(!status.bound);
      })
      .catch(() => {});
    void window.collabute.dictation.getHistory().then((entries) => {
      if (active) setHistory(withText(parseDictationHistory(entries)));
    });
    const unsubscribe = window.collabute.dictation.onHistory((entries) => {
      if (active) setHistory(withText(entries));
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

  const saveShortcut = useCallback(
    (next: DictationShortcut) => window.collabute.dictation.setShortcut(next),
    []
  );

  const saveTransformShortcut = useCallback(
    async (next: DictationShortcut) => {
      const result = await window.collabute.dictation.setTransformShortcut(next);
      if (result.success) setTransformTaken(false);
      return result;
    },
    []
  );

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

  const dictationBroken = shortcutFailed(health, "dictation");
  const flowBroken = shortcutFailed(health, "flow");
  const flowBlocked = flowBlockedByDictation(shortcut, keyPlatform);
  const key = dictationShortcutParts(shortcut, keyPlatform).join(" ");
  const detail = dictationBroken
    ? t("Not working right now. See below.")
    : shortcut.kind === "combo"
      ? t("Press to start talking. Press again to finish.")
      : hold
        ? t(
            "Hold {key} to talk, let go to finish. Double-tap for hands-free.",
            { key }
          )
        : t("Double-tap to start talking. Tap once to finish.");
  const clash = systemDictationClash(systemKey, shortcut, agentShortcut);
  const clashKeys = shownShortcutKeys(
    clash === "dictation" ? shortcut : agentShortcut,
    keyPlatform
  ).join(" ");
  const agentOff = dictationShortcutsMatch(shortcut, agentShortcut);

  return (
    <div className="space-y-10">
      <SettingsSection
        label={t("Shortcut")}
        description={t("Speak into whatever field your cursor is in.")}
      >
        <ShortcutSettingRow
          title={t("Start and finish")}
          description={detail}
          shortcut={shortcut}
          defaultShortcut={DEFAULT_DICTATION_SHORTCUT}
          save={saveShortcut}
          onSaved={setShortcut}
        />
        <ShortcutSettingRow
          title={t("Rewrite selection")}
          description={t(
            "Select text in any app and press it. Pick the transform it runs on the Dictation page."
          )}
          shortcut={transformShortcut}
          defaultShortcut={DEFAULT_TRANSFORM_SHORTCUT}
          save={saveTransformShortcut}
          onSaved={setTransformShortcut}
        >
          {transformTaken ? (
            <p className="mt-2 text-small text-destructive" role="alert">
              {t(
                "Another app uses this shortcut, so Rewrite selection is off. Pick another one."
              )}
            </p>
          ) : null}
        </ShortcutSettingRow>
        <SettingsRow
          title={t("Hold to talk")}
          description={
            shortcut.kind === "combo"
              ? t(
                  "Works with a single key like ⌃. A key combination starts and finishes with a press."
                )
              : t("Off: double-tap {key} to start, tap once to finish.", {
                  key,
                })
          }
          control={
            <Switch
              checked={hold && shortcut.kind === "modifier"}
              onCheckedChange={(checked) => void changeHold(checked)}
              disabled={holdSaving || shortcut.kind === "combo"}
              aria-label={t("Hold to talk")}
            />
          }
        >
          {holdError ? (
            <p className="mt-2 text-small text-destructive" role="alert">
              {holdError}
            </p>
          ) : null}
        </SettingsRow>
        {keyPlatform === "windows" && dictationBroken ? (
          <SettingsRow
            title={t("The dictation shortcut isn’t working")}
            description={
              <span role="alert">
                {shortcut.kind === "modifier"
                  ? t(
                      "Collabute couldn’t start its keyboard listener on this PC, so double-tapping {key} won’t start dictation. Choose a key combination with Change instead, or quit Collabute from the tray icon and open it again.",
                      { key }
                    )
                  : t(
                      "Another app is using {keys}, so it won’t start dictation. Choose a different shortcut with Change.",
                      {
                        keys: dictationShortcutParts(shortcut, keyPlatform).join(
                          "+"
                        ),
                      }
                    )}
              </span>
            }
          />
        ) : null}
        {keyPlatform === "windows" && flowBroken && !flowBlocked ? (
          <SettingsRow
            title={t("The Talk to Obvee shortcut isn’t working")}
            description={
              <span role="alert">
                {t(
                  "Another app is using {keys}, so pressing it won’t reach Obvee. Use the Talk to Obvee button on the home screen. To get the shortcut back, close the other app, then quit Collabute from the tray icon and open it again.",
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
        {keyPlatform === "windows" && flowBlocked ? (
          <SettingsRow
            title={t("Obvee is off")}
            description={t(
              "Obvee uses {keys} too. Change the dictation shortcut to get it back.",
              { keys: flowShortcutLabel(keyPlatform) }
            )}
          />
        ) : null}
        {agentOff && keyPlatform !== "windows" ? (
          <SettingsRow
            title={t("Obvee is off")}
            description={t(
              "Obvee has the same shortcut. Change one of them to use both."
            )}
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

      <DictationMicSettings />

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
        <SettingsRow
          title={t("Learn from my corrections")}
          description={t(
            "When you fix a name or word right after dictating it, it's added to your dictionary. The text in the field is read only on this Mac."
          )}
          control={
            <Switch
              checked={learn}
              onCheckedChange={(checked) => void changeLearn(checked)}
              disabled={learnSaving}
              aria-label={t("Learn from my corrections")}
            />
          }
        >
          {learnError ? (
            <p className="mt-2 text-small text-destructive" role="alert">
              {learnError}
            </p>
          ) : null}
        </SettingsRow>
      </SettingsSection>

      <SettingsSection label={t("Audio")}>
        <SettingsRow
          title={t("Keep audio of my dictations for 14 days")}
          description={t(
            "Saved on this Mac only, up to 200 MB, so you can play your dictations back. Turning this off deletes that audio. Even when it's off, dictations that couldn't be transcribed or were cut off by a crash keep their audio until you retry or delete them. While you talk, your voice is also saved to a temporary file so a crash can't lose it. That file is deleted once the dictation is transcribed."
          )}
          control={
            <Switch
              checked={keepAudio}
              onCheckedChange={(checked) => void changeKeepAudio(checked)}
              disabled={keepAudioSaving}
              aria-label={t("Keep audio of my dictations for 14 days")}
            />
          }
        >
          {keepAudioError ? (
            <p className="mt-2 text-small text-destructive" role="alert">
              {keepAudioError}
            </p>
          ) : null}
        </SettingsRow>
      </SettingsSection>

      <SettingsSection label={t("Milestones")}>
        <FlowMilestonesSetting />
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
                        "col-start-1 row-start-1 size-3.5 transition-[opacity,scale] duration-200 ease-[var(--ease-out-strong)]",
                        copiedId === entry.id
                          ? "scale-75 opacity-0"
                          : "scale-100 opacity-100"
                      )}
                    />
                    <HugeiconsIcon
                      icon={Tick02Icon}
                      className={cn(
                        "col-start-1 row-start-1 size-3.5 text-[var(--tone-mint)] transition-[opacity,scale] duration-200 ease-[var(--ease-out-strong)]",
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
