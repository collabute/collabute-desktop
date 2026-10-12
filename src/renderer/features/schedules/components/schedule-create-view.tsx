import { useMemo, useState, type FormEvent } from "react";
import type { CreateScheduleInput, ScheduleKind } from "@shared/types";
import { Button } from "@renderer/components/ui/button";
import { Input } from "@renderer/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@renderer/components/ui/select";
import { Textarea } from "@renderer/components/ui/textarea";
import { TimePicker } from "@renderer/components/ui/time-picker";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { PAGE_CONTENT_CLASS } from "@renderer/components/layout/page-container";
import { cn } from "@renderer/lib/utils";
import { getDeviceTimezone } from "@renderer/features/settings/lib/timezone";
import { useCreateSchedule } from "../hooks/use-schedule-queries";
import { buildFollowUpRunAt } from "../lib/routines";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { SCHEDULE_EVENTS } from "@renderer/lib/analytics/events";
import { getIntlLocale, t } from "@renderer/lib/i18n";

interface ScheduleCreateViewProps {
  onCreated: (scheduleId: string) => void;
  onCancel: () => void;
}

type CadencePreset =
  | "weekday-morning"
  | "monday"
  | "friday"
  | "once-3d"
  | "custom";

const CONTROL_RADIUS = "rounded-[8px]";

const CADENCE_PRESETS: Array<{ id: CadencePreset; label: string }> = [
  { id: "weekday-morning", label: t("Weekday mornings") },
  { id: "monday", label: t("Mondays 9:00") },
  { id: "friday", label: t("Fridays 4:00") },
  { id: "once-3d", label: t("Once in 3 days") },
  { id: "custom", label: t("Custom") },
];

/** Monday-first weekday options; values are cron day numbers (0 = Sunday). */
const WEEKDAY_OPTIONS: Array<{ value: string; label: string }> = [
  1, 2, 3, 4, 5, 6, 0,
].map((day) => ({
  value: String(day),
  // 2023-01-01 was a Sunday; noon UTC keeps the day stable in every timezone.
  label: new Intl.DateTimeFormat(getIntlLocale(), {
    weekday: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(2023, 0, 1 + day, 12))),
}));

function buildSpec(
  preset: CadencePreset,
  customTime: string,
  customWeekday: string
): { kind: ScheduleKind; scheduleSpec: CreateScheduleInput["scheduleSpec"] } {
  if (preset === "once-3d") {
    return {
      kind: "ONE_SHOT",
      scheduleSpec: { type: "once", runAt: buildFollowUpRunAt() },
    };
  }

  if (preset === "weekday-morning") {
    return {
      kind: "RECURRING",
      scheduleSpec: { type: "cron", expression: "0 8 * * 1-5" },
    };
  }

  if (preset === "monday") {
    return {
      kind: "RECURRING",
      scheduleSpec: { type: "cron", expression: "0 9 * * 1" },
    };
  }

  if (preset === "friday") {
    return {
      kind: "RECURRING",
      scheduleSpec: { type: "cron", expression: "0 16 * * 5" },
    };
  }

  const [hourRaw, minuteRaw] = customTime.split(":");
  const hour = Number.parseInt(hourRaw ?? "9", 10);
  const minute = Number.parseInt(minuteRaw ?? "0", 10);
  const weekday = Number.parseInt(customWeekday, 10);
  return {
    kind: "RECURRING",
    scheduleSpec: {
      type: "cron",
      expression: `${Number.isFinite(minute) ? minute : 0} ${Number.isFinite(hour) ? hour : 9} * * ${Number.isFinite(weekday) ? weekday : 1}`,
    },
  };
}

export function ScheduleCreateView({
  onCreated,
  onCancel,
}: ScheduleCreateViewProps) {
  const create = useCreateSchedule();
  const timezone = useMemo(() => getDeviceTimezone(), []);
  const [name, setName] = useState("");
  const [prompt, setPrompt] = useState("");
  const [preset, setPreset] = useState<CadencePreset>("weekday-morning");
  const [customTime, setCustomTime] = useState("09:00");
  const [customWeekday, setCustomWeekday] = useState("1");
  const [reviewFirst, setReviewFirst] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedPrompt = prompt.trim();
    if (!trimmedName) {
      setError(t("Give this routine a name."));
      return;
    }
    if (!trimmedPrompt) {
      setError(t("Say what it should produce."));
      return;
    }

    setError(null);
    const { kind, scheduleSpec } = buildSpec(preset, customTime, customWeekday);

    try {
      const created = await create.mutateAsync({
        kind,
        name: trimmedName,
        prompt: trimmedPrompt,
        timezone,
        scheduleSpec,
        trustMode: reviewFirst ? "confirm_preview" : "auto_execute",
        delivery: { inbox: true },
        source: "manual",
      });
      trackEvent(SCHEDULE_EVENTS.CREATED, {
        kind: created.kind,
        source: created.source,
      });
      onCreated(created.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("Couldn't save this routine")
      );
    }
  };

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex-1 overflow-y-auto">
        <form
          className={PAGE_CONTENT_CLASS}
          onSubmit={(event) => void handleSubmit(event)}
        >
          <div className="space-y-1">
            <h1 className="text-lg font-semibold text-foreground">
              {t("New routine")}
            </h1>
            <p className="text-sm text-muted-foreground">
              {t(
                "Name it, say what it should produce, then pick when it runs."
              )}
            </p>
          </div>

          {error ? <InlineNotice tone="error">{error}</InlineNotice> : null}

          <div className="space-y-8">
            <label className="flex flex-col gap-4" htmlFor="recipe-name">
              <span className="text-xs font-medium text-muted-foreground">
                {t("Name")}
              </span>
              <Input
                id="recipe-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={t("Monday brief")}
                maxLength={200}
                autoComplete="off"
                spellCheck={false}
                className={CONTROL_RADIUS}
              />
            </label>

            <label className="flex flex-col gap-4" htmlFor="recipe-output">
              <span className="text-xs font-medium text-muted-foreground">
                {t("What should it produce")}
              </span>
              <Textarea
                id="recipe-output"
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                placeholder={t(
                  "A short brief of this week’s meetings, open tasks, and blockers."
                )}
                className={cn(CONTROL_RADIUS, "min-h-[120px] text-sm")}
                maxLength={8000}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    (event.metaKey || event.ctrlKey)
                  ) {
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
              />
            </label>

            <fieldset className="flex flex-col gap-4">
              <legend className="contents">
                <span className="text-xs font-medium text-muted-foreground">
                  {t("When")}
                </span>
              </legend>
              <div className="flex flex-wrap gap-1.5">
                {CADENCE_PRESETS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setPreset(option.id)}
                    className={cn(
                      CONTROL_RADIUS,
                      "px-2.5 py-1 text-meta transition-colors",
                      preset === option.id
                        ? "bg-muted text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              {preset === "custom" ? (
                <div className="grid grid-cols-2 gap-5">
                  <label
                    className="flex min-w-0 flex-col gap-4"
                    htmlFor="recipe-day"
                  >
                    <span className="text-xs font-medium text-muted-foreground">
                      {t("Day")}
                    </span>
                    <Select
                      value={customWeekday}
                      onValueChange={setCustomWeekday}
                    >
                      <SelectTrigger
                        id="recipe-day"
                        className={cn(CONTROL_RADIUS, "min-w-0 pe-3")}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {WEEKDAY_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </label>
                  <label
                    className="flex min-w-0 flex-col gap-4"
                    htmlFor="recipe-time"
                  >
                    <span className="text-xs font-medium text-muted-foreground">
                      {t("Time")}
                    </span>
                    <TimePicker
                      id="recipe-time"
                      value={customTime}
                      onChange={setCustomTime}
                      className={CONTROL_RADIUS}
                    />
                  </label>
                </div>
              ) : null}
            </fieldset>

            <label className="flex items-start gap-2.5 text-small text-foreground">
              <input
                type="checkbox"
                checked={reviewFirst}
                onChange={(event) => setReviewFirst(event.target.checked)}
                className="mt-0.5 size-4 shrink-0 rounded-[4px] accent-primary"
              />
              <span>
                {t("I’ll review each brief")}
                <span className="mt-1.5 block text-caption text-muted-foreground">
                  {t("Uncheck to let it land quietly in Inbox.")}
                </span>
              </span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-6">
            <Button
              type="button"
              variant="ghost"
              onClick={onCancel}
              disabled={create.isPending}
              className={CONTROL_RADIUS}
            >
              {t("Cancel")}
            </Button>
            <Button
              type="submit"
              disabled={create.isPending}
              className={CONTROL_RADIUS}
            >
              {create.isPending ? t("Saving…") : t("Save routine")}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
