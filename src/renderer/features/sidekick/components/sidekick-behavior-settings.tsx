import { useEffect, useRef, useState } from "react";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { CheckmarkCircle01Icon, LinerIcon } from "@hugeicons/core-free-icons";
import { cn } from "@renderer/lib/utils";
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

function ToggleRow({
  label,
  description,
  checked,
  disabled,
  onCheckedChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <label
      className={cn(
        "flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-muted/15 px-3 py-2.5",
        disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
      )}
    >
      <span className="min-w-0">
        <span className="block text-xs font-medium text-foreground">
          {label}
        </span>
        <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
          {description}
        </span>
      </span>
      <Switch
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
      />
    </label>
  );
}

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
      <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
        <HugeiconsIcon icon={LinerIcon} className="h-3 w-3 animate-spin" />
        Saving
      </span>
    );
  }
  if (showSaved) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-success">
        <HugeiconsIcon icon={CheckmarkCircle01Icon} className="h-3 w-3" />
        Saved
      </span>
    );
  }
  return null;
}

function SectionHeader({
  title,
  isSaving,
}: {
  title: string;
  isSaving?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {title}
      </h4>
      {isSaving !== undefined ? <SavedIndicator isSaving={isSaving} /> : null}
    </div>
  );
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
    <div className="space-y-6">
      <section className="space-y-2">
        <SectionHeader title="What it sends" isSaving={isSaving} />
        <ToggleRow
          label="Meeting prep"
          description="A heads-up before each meeting with the context you'll want."
          checked={settings.meetingPrepEnabled}
          disabled={disabled}
          onCheckedChange={(checked) =>
            onUpdate({ meetingPrepEnabled: checked })
          }
        />
        <ToggleRow
          label="Follow-up nudges"
          description="A gentle poke when an action item is waiting on someone."
          checked={settings.followUpsEnabled}
          disabled={disabled}
          onCheckedChange={(checked) => onUpdate({ followUpsEnabled: checked })}
        />
        <ToggleRow
          label="Meeting recaps"
          description="Decisions and action items, right after the meeting wraps."
          checked={settings.afterMeetingAnnouncementsEnabled}
          disabled={disabled}
          onCheckedChange={(checked) =>
            onUpdate({ afterMeetingAnnouncementsEnabled: checked })
          }
        />
      </section>

      <section className="space-y-2">
        <SectionHeader title="Voice" />
        <div
          role="radiogroup"
          aria-label="Sidekick voice"
          className="flex w-fit items-center gap-1 rounded-lg border border-border bg-muted/15 p-1"
        >
          {IMESSAGE_AGENT_TONES.map((tone) => (
            <button
              key={tone}
              type="button"
              role="radio"
              aria-checked={settings.tone === tone}
              disabled={disabled}
              onClick={() => onUpdate({ tone })}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                settings.tone === tone
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
                disabled && "cursor-not-allowed opacity-60"
              )}
            >
              {SIDEKICK_TONE_LABELS[tone]}
            </button>
          ))}
        </div>
        <MessageBubble className="text-muted-foreground">
          {SIDEKICK_TONE_SAMPLES[settings.tone as ImessageAgentTone] ??
            SIDEKICK_TONE_SAMPLES.balanced}
        </MessageBubble>
      </section>

      <section className="space-y-2">
        <SectionHeader title="Quiet hours" />
        <ToggleRow
          label="Hold texts overnight"
          description={
            settings.quietHoursEnabled
              ? formatQuietHoursSummary(
                  settings.quietHoursStart,
                  settings.quietHoursEnd,
                  timezone
                )
              : "Non-urgent texts wait until morning instead of buzzing at night."
          }
          checked={settings.quietHoursEnabled}
          disabled={disabled}
          onCheckedChange={(checked) =>
            onUpdate(withTimezone({ quietHoursEnabled: checked }))
          }
        />
        {settings.quietHoursEnabled ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/70 bg-muted/15 px-3 py-2.5">
            <span className="text-xs text-muted-foreground">Quiet from</span>
            <Select
              value={settings.quietHoursStart}
              onValueChange={(value) =>
                onUpdate(withTimezone({ quietHoursStart: value }))
              }
              disabled={disabled}
            >
              <SelectTrigger
                className="h-7 w-[104px] text-xs"
                aria-label="Quiet hours start"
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
            <span className="text-xs text-muted-foreground">to</span>
            <Select
              value={settings.quietHoursEnd}
              onValueChange={(value) =>
                onUpdate(withTimezone({ quietHoursEnd: value }))
              }
              disabled={disabled}
            >
              <SelectTrigger
                className="h-7 w-[104px] text-xs"
                aria-label="Quiet hours end"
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
            {timezone ? (
              <span className="w-full text-[11px] text-muted-foreground">
                Your timezone: {timezone}
              </span>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
