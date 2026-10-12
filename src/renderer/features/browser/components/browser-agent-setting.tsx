import { useState } from "react";
import { Switch } from "@renderer/components/ui/switch";
import { t } from "@renderer/lib/i18n";
import { SettingsRow } from "@renderer/features/settings/components/settings-ui";
import {
  setBrowserAgentEnabled,
  useBrowserAgentEnabled,
} from "../lib/browser-preference";

/** Settings row for the `browserAgentEnabled` UI preference. */
export function BrowserAgentSetting() {
  const enabled = useBrowserAgentEnabled();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleChange = async (next: boolean) => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await setBrowserAgentEnabled(next);
    } catch {
      setError(t("Couldn’t save that. Try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsRow
      title={t("Browser agent (beta)")}
      description={t(
        "Let Collabute open pages and fill forms in a built-in browser. You review every answer before it’s typed, and you always press Submit."
      )}
      control={
        <Switch
          checked={enabled}
          onCheckedChange={(next) => void handleChange(next)}
          disabled={saving}
          aria-label={t("Browser agent (beta)")}
        />
      }
    >
      {error ? (
        <p className="mt-2 text-small text-destructive">{error}</p>
      ) : null}
    </SettingsRow>
  );
}
