import { useEffect, useState } from "react";
import { Switch } from "@renderer/components/ui/switch";
import { t } from "@renderer/lib/i18n";
import { forgetShownMilestones } from "@renderer/features/home/lib/flow-milestone-store";
import { SettingsRow } from "./settings-ui";

/** Turns the Flow milestone notes on Home on or off (on by default). */
export function FlowMilestonesSetting() {
  const [on, setOn] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void window.collabute.ui
      .getPreferences()
      .then((preferences) => {
        if (active) setOn(preferences.dictationMilestones !== false);
      })
      .catch(() => {
        // Keeps the default until preferences load.
      });
    return () => {
      active = false;
    };
  }, []);

  const change = async (next: boolean) => {
    setOn(next);
    setSaving(true);
    setError(null);
    try {
      await window.collabute.ui.setPreferences({ dictationMilestones: next });
      // Progress made while they were off is recorded silently, not celebrated.
      if (next) forgetShownMilestones(localStorage);
    } catch {
      setOn(!next);
      setError(t("Couldn’t save that. Try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsRow
      title={t("Celebrate milestones")}
      description={t(
        "A short note on Home when you reach a word count, like 10,000 words, or keep a dictation streak going."
      )}
      control={
        <Switch
          checked={on}
          onCheckedChange={(checked) => void change(checked)}
          disabled={saving}
          aria-label={t("Celebrate milestones")}
        />
      }
    >
      {error ? (
        <p className="mt-2 text-small text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </SettingsRow>
  );
}
