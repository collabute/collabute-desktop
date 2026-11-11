import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Button } from "@renderer/components/ui/button";
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";
import { voiceKeyPlatform } from "@renderer/lib/platform";
import {
  dictationShortcutError,
  dictationShortcutParts,
  isModifierKey,
  modifierFromKey,
  shortcutFromCapture,
  type DictationShortcut,
  type ShortcutKeyPlatform,
} from "@shared/dictation-shortcut";
import { SettingsRow } from "./settings-ui";

/**
 * Shortcut errors are English strings from src/shared and the main process.
 * Known ones are listed so `t()` can translate them; anything else (or an
 * already-translated message) falls through unchanged.
 */
const SHORTCUT_ERRORS = [
  t("That key can't be a shortcut."),
  t(
    "Hold Command, Control, Option, or Shift with that key. A bare letter would just type."
  ),
  t("That shortcut belongs to the system. Try another combination."),
  t("That shortcut is already used by another app."),
  t("Obvee already uses that shortcut. Pick another one."),
  t("Dictation already uses that shortcut. Pick another one."),
  t("Rewrite selection already uses that shortcut. Pick another one."),
  t("Rewrite selection needs a key combination, like ⌥⇧R."),
  t(
    "Hold Ctrl, Alt or Shift with that key. A bare letter would type instead of dictating."
  ),
  t("The Windows key opens Start. Use Ctrl, Alt or Shift instead."),
];
void SHORTCUT_ERRORS;

export type ShortcutSaveResult = {
  success: boolean;
  shortcut: DictationShortcut;
  error?: string;
};

/** The keys a shortcut shows: a modifier double-tap shows its key twice. */
export function shownShortcutKeys(
  shortcut: DictationShortcut,
  platform: ShortcutKeyPlatform = "mac"
): string[] {
  const keys = dictationShortcutParts(shortcut, platform);
  return shortcut.kind === "modifier" ? [...keys, ...keys] : keys;
}

/**
 * A settings row that shows a shortcut and records a new one: Change, press a
 * modifier twice or a combination, Escape cancels. Used by dictation and by
 * Obvee, which share the same kinds of shortcut.
 */
export function ShortcutSettingRow({
  title,
  description,
  shortcut,
  defaultShortcut,
  save,
  onSaved,
  children,
}: {
  title: ReactNode;
  /** What the shortcut does when not recording a new one. */
  description: ReactNode;
  shortcut: DictationShortcut;
  defaultShortcut: DictationShortcut;
  save: (next: DictationShortcut) => Promise<ShortcutSaveResult>;
  /** The shortcut main kept, after every save (or failed save). */
  onSaved: (shortcut: DictationShortcut) => void;
  children?: ReactNode;
}) {
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const commit = useCallback(
    async (next: DictationShortcut) => {
      setSaving(true);
      setError(null);
      try {
        const result = await save(next);
        onSaved(result.shortcut);
        if (!result.success) {
          setError(
            result.error
              ? t(result.error)
              : t("That shortcut could not be used.")
          );
          return;
        }
        setCapturing(false);
      } catch {
        setError(t("That shortcut could not be used."));
      } finally {
        setSaving(false);
      }
    },
    [onSaved, save]
  );

  useEffect(() => {
    if (!capturing) return;

    void window.collabute.dictation.beginCapture();
    let committed = false;
    const platform = voiceKeyPlatform();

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
        platform
      );
      if ("error" in result) {
        setError(t(result.error));
        return;
      }
      committed = true;
      void commit(result.shortcut);
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (committed || !isModifierKey(event.key)) return;
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey)
        return;
      const next: DictationShortcut = {
        kind: "modifier",
        modifier: modifierFromKey(event.key),
      };
      const unusable = dictationShortcutError(next, platform);
      if (unusable) {
        setError(t(unusable));
        return;
      }
      void commit(next);
    };

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      void window.collabute.dictation.endCapture();
    };
  }, [capturing, commit]);

  const platform = voiceKeyPlatform();
  const keys = dictationShortcutParts(shortcut, platform);
  const shownKeys = shownShortcutKeys(shortcut, platform);

  return (
    <SettingsRow
      title={title}
      description={
        <span role="status">
          {capturing ? t("Press a shortcut. Escape cancels.") : description}
        </span>
      }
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
              void commit(defaultShortcut);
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
      {children}
    </SettingsRow>
  );
}
