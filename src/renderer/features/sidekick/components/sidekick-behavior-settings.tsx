import { useEffect, useRef, useState } from "react";
import { t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { CheckmarkCircle01Icon, LinerIcon } from "@hugeicons/core-free-icons";
import { Switch } from "@renderer/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@renderer/components/ui/select";
import {
  IMESSAGE_AGENT_TONES,
  type ImessageAgentSettings,
  type ImessageAgentTone,
  type UpdateImessageAgentSettingsInput,
} from "@shared/types";
import {
  QUIET_HOURS_TIME_OPTIONS,
  SIDEKICK_TONE_LABELS,
  SIDEKICK_TONE_SAMPLES,
  formatQuietHoursSummary,
  getSystemTimezone,
} from "../lib/sidekick-state";
import { MessageBubble } from "./message-bubble-preview";
import {
  SettingsChoice,
  SettingsRow,
  SettingsSection,
} from "@renderer/features/settings/components/settings-ui";

/** Quiet "Saving… / Saved ✓" indicator — replaces per-toggle toasts. */
function SavedIndicator({ isSaving }: { isSaving: boolean }) {
  const [showSaved, setShowSaved] = useState(false);
  const wasSaving = useRef(false);

  useEffect(() => {
    if (wasSaving.current && !isSaving) {
      setShowSaved(true);
      const timeout = window.setTimeout(() => setShowSaved(false), 2000);
      return () => window.clearTimeout(timeout);
    }
    wasSaving.current = isSaving;
  }, [isSaving]);

  if (isSaving) {
    return (
      <span className="inline-flex items-center gap-1 text-caption text-muted-foreground">
        <HugeiconsIcon icon={LinerIcon} className="h-3 w-3 animate-spin" />
        {t("Saving…")}
      </span>
    );
  }
  if (showSaved) {
    return (
      <span className="inline-flex items-center gap-1 text-caption text-[var(--tone-mint)]">
        <HugeiconsIcon icon={CheckmarkCircle01Icon} className="h-3 w-3" />
        {t("Saved")}
      </span>
    );
  }
  return null;
}

interface SidekickBehaviorSettingsProps {
  settings: ImessageAgentSettings;
  disabled: boolean;
  isSaving: boolean;
  onUpdate: (updates: UpdateImessageAgentSettingsInput) => void;
}

/**
 * Everything the sidekick does once connected: what it sends, how it
 * sounds (with a live sample text), and when it stays quiet — with the
 * actual hours visible, not hidden behind a toggle.
 */
export function SidekickBehaviorSettings({
  settings,
  disabled,
  isSaving,
  onUpdate,
}: SidekickBehaviorSettingsProps) {
  const systemTimezone = getSystemTimezone();
  const timezone =
    settings.timezone && settings.timezone !== "UTC"
      ? settings.timezone
      : (systemTimezone ?? settings.timezone);

  // First edit to quiet hours also pins the timezone so "6 PM" means the
  // user's 6 PM, not the server's.
  const withTimezone = (
    updates: UpdateImessageAgentSettingsInput
  ): UpdateImessageAgentSettingsInput =>
    (settings.timezone && settings.timezone !== "UTC") || !systemTimezone
      ? updates
      : { ...updates, timezone: systemTimezone };

  return (
    <div className="space-y-10">
      <SettingsSection
        label={t("What it sends")}
        action={<SavedIndicator isSaving={isSaving} />}
      >
        <SettingsRow
          title={t("Meeting prep")}
          description={t(
            "A heads-up before each meeting with the context you’ll want."
          )}
          control={
            <Switch
              checked={settings.meetingPrepEnabled}
              onCheckedChange={(checked) =>
                onUpdate({ meetingPrepEnabled: checked })
              }
              disabled={disabled}
              aria-label={t("Meeting prep")}
            />
          }
        />
        <SettingsRow
          title={t("Follow-up nudges")}
          description={t(
            "A gentle poke when an action item is waiting on someone."
          )}
          control={
            <Switch
              checked={settings.followUpsEnabled}
              onCheckedChange={(checked) =>
                onUpdate({ followUpsEnabled: checked })
              }
              disabled={disabled}
              aria-label={t("Follow-up nudges")}
            />
          }
        />
        <SettingsRow
          title={t("Meeting recaps")}
          description={t(
            "Decisions and action items, right after the meeting wraps."
          )}
          control={
            <Switch
              checked={settings.afterMeetingAnnouncementsEnabled}
              onCheckedChange={(checked) =>
                onUpdate({ afterMeetingAnnouncementsEnabled: checked })
              }
              disabled={disabled}
              aria-label={t("Meeting recaps")}
            />
          }
        />
      </SettingsSection>

      <SettingsSection label={t("Voice")}>
        <SettingsRow
          title={t("How it sounds")}
          control={
            <SettingsChoice
              options={IMESSAGE_AGENT_TONES.map((tone) => ({
                id: tone,
                label: SIDEKICK_TONE_LABELS[tone],
              }))}
              value={settings.tone as ImessageAgentTone}
              onChange={(tone) => onUpdate({ tone })}
              ariaLabel={t("Sidekick voice")}
              disabled={disabled}
            />
          }
        >
          <MessageBubble className="mt-4 text-muted-foreground">
            {SIDEKICK_TONE_SAMPLES[settings.tone as ImessageAgentTone] ??
              SIDEKICK_TONE_SAMPLES.balanced}
          </MessageBubble>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection label={t("Quiet hours")}>
        <SettingsRow
          title={t("Hold texts overnight")}
          description={
            settings.quietHoursEnabled
              ? formatQuietHoursSummary(
                  settings.quietHoursStart,
                  settings.quietHoursEnd,
                  timezone
                )
              : t(
                  "Non-urgent texts wait until morning instead of buzzing at night."
                )
          }
          control={
            <Switch
              checked={settings.quietHoursEnabled}
              onCheckedChange={(checked) =>
                onUpdate(withTimezone({ quietHoursEnabled: checked }))
              }
              disabled={disabled}
              aria-label={t("Hold texts overnight")}
            />
          }
        />
        {settings.quietHoursEnabled ? (
          <SettingsRow
            title={t("From")}
            description={
              timezone
                ? t("Your timezone: {timezone}", { timezone })
                : undefined
            }
            control={
              <>
                <QuietHoursSelect
                  value={settings.quietHoursStart}
                  onChange={(value) =>
                    onUpdate(withTimezone({ quietHoursStart: value }))
                  }
                  disabled={disabled}
                  label={t("Quiet hours start")}
                />
                <span className="text-small text-muted-foreground">
                  {t("to")}
                </span>
                <QuietHoursSelect
                  value={settings.quietHoursEnd}
                  onChange={(value) =>
                    onUpdate(withTimezone({ quietHoursEnd: value }))
                  }
                  disabled={disabled}
                  label={t("Quiet hours end")}
                />
              </>
            }
          />
        ) : null}
      </SettingsSection>
    </div>
  );
}

function QuietHoursSelect({
  value,
  onChange,
  disabled,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  label: string;
}) {
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger
        className="h-8 w-[112px] rounded-full text-small"
        aria-label={label}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {QUIET_HOURS_TIME_OPTIONS.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
