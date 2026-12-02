import { yearInReviewSettingsVisible } from "@shared/year-in-review";
import { Button } from "@renderer/components/ui/button";
import { t } from "@renderer/lib/i18n";
import {
  SettingsRow,
  SettingsSection,
} from "@renderer/features/settings/components/settings-ui";
import { openYearInReview } from "../lib/open";

/** Settings › Profile: replay the year in review, through Jan 31. */
export function YearInReviewSettingsEntry() {
  if (!yearInReviewSettingsVisible(new Date())) return null;
  return (
    <SettingsSection label={t("Your 2026")}>
      <SettingsRow
        title={t("Your 2026 in Collabute")}
        description={t(
          "Your year in meetings and Flow, played back. Only you can see it."
        )}
        control={
          <Button
            size="sm"
            variant="secondary"
            onClick={() => openYearInReview("settings")}
          >
            {t("Play")}
          </Button>
        }
      />
    </SettingsSection>
  );
}
