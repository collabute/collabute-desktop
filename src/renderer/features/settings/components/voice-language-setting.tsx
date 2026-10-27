import { useEffect, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@renderer/components/ui/select";
import { t } from "@renderer/lib/i18n";
import { APP_LANGUAGES, APP_LANGUAGE_INFO } from "@shared/i18n/languages";
import { normalizeVoiceLanguage, type VoiceLanguage } from "@shared/types";
import { SettingsRow } from "./settings-ui";

/**
 * The language the user talks to Flow and dictates in. The speech model
 * takes one language at a time, so someone with an English interface who
 * speaks Persian picks it here.
 */
export function VoiceLanguageSetting() {
  const [language, setLanguage] = useState<VoiceLanguage>("app");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void window.collabute.ui
      .getPreferences()
      .then((preferences) => setLanguage(normalizeVoiceLanguage(preferences.voiceLanguage)))
      .catch(() => {
        // Keeps the default until preferences load.
      });
  }, []);

  const change = async (value: string) => {
    const next = normalizeVoiceLanguage(value);
    const previous = language;
    setLanguage(next);
    setError(null);
    try {
      await window.collabute.ui.setPreferences({ voiceLanguage: next });
    } catch {
      setLanguage(previous);
      setError(t("Couldn’t save that. Try again."));
    }
  };

  return (
    <SettingsRow
      title={t("Talk to Flow in")}
      description={t("The language you speak to Flow and dictate in.")}
      control={
        <Select value={language} onValueChange={(value) => void change(value)}>
          <SelectTrigger className="h-9 w-[190px] rounded-full" aria-label={t("Talk to Flow in")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="app">{t("Same as the app")}</SelectItem>
            {APP_LANGUAGES.map((id) => (
              <SelectItem key={id} value={id}>
                {APP_LANGUAGE_INFO[id].nativeName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
    >
      {error ? <p className="mt-2 text-small text-destructive">{error}</p> : null}
    </SettingsRow>
  );
}
