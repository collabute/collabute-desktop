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
 * The language the user talks to Flow and dictates in. "Any language" (the
 * default) lets the speech model detect it, so people can switch languages.
 * Picking one locks the speech model to it.
 */
export function VoiceLanguageSetting() {
  const [language, setLanguage] = useState<VoiceLanguage>("auto");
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
      title={t("Talk to Obvee in")}
      description={t(
        "Obvee understands any language you speak. Pick one only if you always speak it."
      )}
      control={
        <Select value={language} onValueChange={(value) => void change(value)}>
          <SelectTrigger
            className="h-9 w-[190px] rounded-full"
            aria-label={t("Talk to Obvee in")}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="auto">{t("Any language")}</SelectItem>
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
