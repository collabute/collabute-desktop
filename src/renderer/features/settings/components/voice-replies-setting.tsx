import { useEffect, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@renderer/components/ui/select";
import { t } from "@renderer/lib/i18n";
import { isWindowsPlatform } from "@renderer/lib/platform";
import {
  normalizeVoiceRepliesMode,
  type VoiceRepliesMode,
} from "@shared/types";
import { SettingsRow } from "./settings-ui";

/**
 * When the voice agent answers out loud. You can always talk to it; with
 * replies off (or no headphones in "headphones only") answers show on the
 * notch instead.
 */
export function VoiceRepliesSetting() {
  const [mode, setMode] = useState<VoiceRepliesMode>("always");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void window.collabute.ui
      .getPreferences()
      .then((preferences) =>
        setMode(normalizeVoiceRepliesMode(preferences.voiceReplies))
      )
      .catch(() => {
        // Keeps the default until preferences load.
      });
  }, []);

  const change = async (value: string) => {
    const next = normalizeVoiceRepliesMode(value);
    const previous = mode;
    setMode(next);
    setError(null);
    try {
      await window.collabute.ui.setPreferences({ voiceReplies: next });
    } catch {
      setMode(previous);
      setError(t("Couldn’t save that. Try again."));
    }
  };

  return (
    <SettingsRow
      title={t("Speak replies")}
      description={
        isWindowsPlatform()
          ? t(
              "You can always talk to Obvee. When replies aren’t spoken, they show at the top of the screen."
            )
          : t(
              "You can always talk to Obvee. When replies aren’t spoken, they show on the notch."
            )
      }
      control={
        <Select value={mode} onValueChange={(value) => void change(value)}>
          <SelectTrigger
            className="h-9 w-[190px] rounded-full"
            aria-label={t("Speak replies")}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="always">{t("Always")}</SelectItem>
            <SelectItem value="headphones">
              {t("Only with headphones")}
            </SelectItem>
            <SelectItem value="off">
              {isWindowsPlatform()
                ? t("Never, on screen only")
                : t("Never, notch only")}
            </SelectItem>
          </SelectContent>
        </Select>
      }
    >
      {error ? (
        <p className="mt-2 text-small text-destructive">{error}</p>
      ) : null}
    </SettingsRow>
  );
}
