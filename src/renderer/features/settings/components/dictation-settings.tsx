import { useCallback, useEffect, useRef, useState } from "react";
import { Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { cn } from "@renderer/lib/utils";
import {
  parseDictationHistory,
  type DictationHistoryEntry,
} from "@shared/dictation-history";
import type { DictationAllowance } from "@shared/dictation-allowance";
import type { FnKeyUsage } from "@shared/dictation-fn-key";
import {
  DEFAULT_DICTATION_SHORTCUT,
  dictationShortcutParts,
  isHoldToTalkShortcut,
  isModifierKey,
  modifierFromKey,
  shortcutFromCapture,
  type DictationShortcut,
} from "@shared/dictation-shortcut";
import { isMacPlatform } from "@renderer/lib/platform";
import { SettingsRow, SettingsSection } from "./settings-ui";
import { VoiceRepliesSetting } from "./voice-replies-setting";
import { VoiceLanguageSetting } from "./voice-language-setting";
import { CloudBrowserSetting } from "./cloud-browser-setting";
import { FlowChromeSetting } from "./flow-chrome-setting";
import { LocalAgentsSettings } from "./local-agents-settings";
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
  const [shortcut, setShortcut] = useState<DictationShortcut>(
    DEFAULT_DICTATION_SHORTCUT
  );
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState<DictationHistoryEntry[]>([]);
  const [allowance, setAllowance] = useState<DictationAllowance | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [fnUsage, setFnUsage] = useState<FnKeyUsage>("nothing");
  const copiedTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!isMac) return;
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
    void window.collabute.dictation.getAllowance().then((stored) => {
      if (active) setAllowance(stored);
    });
    const unsubscribeAllowance = window.collabute.dictation.onAllowance(
      (next) => {
        if (active) setAllowance(next);
      }
    );
    return () => {
      active = false;
      unsubscribe();
      unsubscribeAllowance();
      if (copiedTimer.current !== null)
        window.clearTimeout(copiedTimer.current);
    };
  }, [isMac]);

  // The macOS setting can change while Settings is open, so re-read on focus.
  useEffect(() => {
    if (!isMac) return;
    let active = true;
    const read = () => {
      void window.collabute.dictation.getFnKeyUsage().then((usage) => {
        if (active) setFnUsage(usage);
      });
    };
    read();
    window.addEventListener("focus", read);
    return () => {
      active = false;
      window.removeEventListener("focus", read);
    };
  }, [isMac]);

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

      const result = shortcutFromCapture({
        key: event.key,
        metaKey: event.metaKey,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        shiftKey: event.shiftKey,
      });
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
      void save({ kind: "modifier", modifier: modifierFromKey(event.key) });
    };

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      void window.collabute.dictation.endCapture();
    };
  }, [capturing, save]);

  if (!isMac) {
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

  const keys = dictationShortcutParts(shortcut);
  const holdToTalk = isHoldToTalkShortcut(shortcut);
  // Other modifier shortcuts are a double-tap, so show the key twice.
  const shownKeys =
    shortcut.kind === "modifier" && !holdToTalk ? [...keys, ...keys] : keys;
  const detail = capturing
    ? t("Press a shortcut. Escape cancels.")
    : holdToTalk
      ? t("Hold to talk. Let go to finish.")
      : shortcut.kind === "modifier"
        ? t("Double-tap to start talking. Tap once to finish.")
        : t("Press to start talking. Press again to finish.");

  return (
    <div className="space-y-10">
      <SettingsSection
        label={t("Shortcut")}
        description={
          allowance?.limited && allowance.limit != null
            ? t(
                "Speak into whatever field your cursor is in. {used} of {limit} words used this month.",
                { used: allowance.used, limit: allowance.limit }
              )
            : t("Speak into whatever field your cursor is in.")
        }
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
              {!holdToTalk ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  disabled={saving || capturing}
                  onClick={() => {
                    void save({ kind: "modifier", modifier: "fn" });
                  }}
                >
                  {t("Hold fn")}
                </Button>
              ) : null}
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
        <SettingsRow
          title={t("Talk to Flow")}
          description={
            shortcut.kind === "modifier" && shortcut.modifier === "command"
              ? t(
                  "Off while dictation uses ⌘. Switch dictation to Hold fn to use a ⌘ double-tap for the agent."
                )
              : t(
                  "Double-tap ⌘ and say what you need. Flow does it and answers out loud."
                )
          }
          control={
            <div dir="ltr" className="flex gap-1.5" aria-hidden="true">
              {["⌘", "⌘"].map((key, index) => (
                <kbd
                  key={`agent-${index}`}
                  className="grid h-9 min-w-9 place-items-center rounded-[10px] border border-border bg-foreground/[0.04] px-2 font-mono text-small text-foreground"
                >
                  {key}
                </kbd>
              ))}
            </div>
          }
        />
        <VoiceRepliesSetting />
        <VoiceLanguageSetting />
        <FlowChromeSetting />
        <CloudBrowserSetting />
        {holdToTalk && fnUsage !== "nothing" ? (
          <SettingsRow
            title={t("Stop fn from opening other things")}
            description={t(
              "macOS also acts when you let go of fn. In Keyboard settings, set “Press 🌐 key to” to “Do Nothing”."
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

      <LocalAgentsSettings />

      <SettingsSection label={t("Recent")}>
        {history.length === 0 ? (
          <SettingsRow
            title={t("Nothing dictated yet")}
            description={t(
              "What you dictate shows up here for a while, so you can copy it again."
            )}
          />
        ) : (
          history.map((entry) => (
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
