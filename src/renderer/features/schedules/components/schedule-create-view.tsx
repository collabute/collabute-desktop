import { useMemo, useState } from "react";
import type {
  CreateScheduleInput,
  ScheduleKind,
  ScheduleTrustMode,
} from "@shared/types";
import { Button } from "@renderer/components/ui/button";
import { Input } from "@renderer/components/ui/input";
import { Textarea } from "@renderer/components/ui/textarea";
import { Switch } from "@renderer/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@renderer/components/ui/select";
import { Tabs, type TabItem } from "@renderer/components/ui/tabs";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { PAGE_CONTENT_CLASS } from "@renderer/components/layout/page-container";
import {
  getDeviceTimezone,
  getTimezoneOptions,
} from "@renderer/features/settings/lib/timezone";
import { useCreateSchedule } from "../hooks/use-schedule-queries";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { SCHEDULE_EVENTS } from "@renderer/lib/analytics/events";

interface ScheduleCreateViewProps {
  onCreated: (scheduleId: string) => void;
  onCancel: () => void;
}

const KIND_TABS: TabItem<ScheduleKind>[] = [
  { id: "ONE_SHOT", label: "One-time" },
  { id: "RECURRING", label: "Recurring" },
];

const WEEKDAYS = [
  { id: "MO", label: "Mon" },
  { id: "TU", label: "Tue" },
  { id: "WE", label: "Wed" },
  { id: "TH", label: "Thu" },
  { id: "FR", label: "Fri" },
  { id: "SA", label: "Sat" },
  { id: "SU", label: "Sun" },
] as const;

function toDatetimeLocalValue(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const h = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${d}T${h}:${min}`;
}

function defaultRunAtLocal(): string {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  return toDatetimeLocalValue(d);
}

export function ScheduleCreateView({
  onCreated,
  onCancel,
}: ScheduleCreateViewProps) {
  const create = useCreateSchedule();
  const deviceTimezone = useMemo(() => getDeviceTimezone(), []);
  const timezoneOptions = useMemo(
    () => getTimezoneOptions(deviceTimezone),
    [deviceTimezone]
  );

  const [name, setName] = useState("");
  const [prompt, setPrompt] = useState("");
  const [kind, setKind] = useState<ScheduleKind>("ONE_SHOT");
  const [runAtLocal, setRunAtLocal] = useState(defaultRunAtLocal);
  const [frequency, setFrequency] = useState<"daily" | "weekly">("weekly");
  const [weekday, setWeekday] = useState<string>("MO");
  const [timeLocal, setTimeLocal] = useState("09:00");
  const [timezone, setTimezone] = useState(deviceTimezone);
  const [trustMode, setTrustMode] =
    useState<ScheduleTrustMode>("auto_execute");
  const [deliverInbox, setDeliverInbox] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const buildInput = (): CreateScheduleInput | null => {
    const trimmedName = name.trim();
    const trimmedPrompt = prompt.trim();
    if (!trimmedName || !trimmedPrompt) {
      setError("Name and instructions are required.");
      return null;
    }

    if (kind === "ONE_SHOT") {
      const runAt = new Date(runAtLocal);
      if (Number.isNaN(runAt.getTime())) {
        setError("Enter a valid run time.");
        return null;
      }
      return {
        kind: "ONE_SHOT",
        name: trimmedName,
        prompt: trimmedPrompt,
        timezone,
        scheduleSpec: { type: "once", runAt: runAt.toISOString() },
        trustMode,
        delivery: { inbox: deliverInbox },
        source: "manual",
      };
    }

    const [hourRaw, minuteRaw] = timeLocal.split(":");
    const hour = Number.parseInt(hourRaw ?? "9", 10);
    const minute = Number.parseInt(minuteRaw ?? "0", 10);
    if (!Number.isFinite(hour) || !Number.isFinite(minute)) {
      setError("Enter a valid time.");
      return null;
    }

    const rrule =
      frequency === "daily"
        ? `FREQ=DAILY;BYHOUR=${hour};BYMINUTE=${minute}`
        : `FREQ=WEEKLY;BYDAY=${weekday};BYHOUR=${hour};BYMINUTE=${minute}`;

    return {
      kind: "RECURRING",
      name: trimmedName,
      prompt: trimmedPrompt,
      timezone,
      scheduleSpec: { type: "rrule", rrule },
      trustMode,
      delivery: { inbox: deliverInbox },
      source: "manual",
    };
  };

  const handleSubmit = async () => {
    setError(null);
    const input = buildInput();
    if (!input) return;

    try {
      const created = await create.mutateAsync(input);
      trackEvent(SCHEDULE_EVENTS.CREATED, {
        kind: created.kind,
        source: created.source,
      });
      onCreated(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create schedule");
    }
  };

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex-1 overflow-y-auto">
        <div className={PAGE_CONTENT_CLASS}>
          <div className="space-y-1">
            <h1 className="text-lg font-semibold text-foreground">
              New automation
            </h1>
            <p className="text-sm text-muted-foreground">
              Schedule an agent to run later and deliver a report to your inbox.
            </p>
          </div>

          {error && <InlineNotice tone="error">{error}</InlineNotice>}

          <div className="space-y-5">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                Name
              </span>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Monday task digest"
                maxLength={200}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                Instructions
              </span>
              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Summarize my open tasks and blockers. Prefer read-only tools."
                className="min-h-[120px] font-mono text-sm"
                maxLength={8000}
              />
            </label>

            <div className="space-y-2">
              <span className="text-xs font-medium text-muted-foreground">
                Type
              </span>
              <Tabs
                tabs={KIND_TABS}
                activeTab={kind}
                onChange={setKind}
                ariaLabel="Schedule type"
                variant="segmented"
              />
            </div>

            {kind === "ONE_SHOT" ? (
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Run at
                </span>
                <Input
                  type="datetime-local"
                  value={runAtLocal}
                  onChange={(e) => setRunAtLocal(e.target.value)}
                />
              </label>
            ) : (
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    Frequency
                  </span>
                  <Select
                    value={frequency}
                    onValueChange={(v) =>
                      setFrequency(v as "daily" | "weekly")
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="daily">Daily</SelectItem>
                      <SelectItem value="weekly">Weekly</SelectItem>
                    </SelectContent>
                  </Select>
                </label>

                {frequency === "weekly" && (
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-muted-foreground">
                      Day
                    </span>
                    <Select value={weekday} onValueChange={setWeekday}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {WEEKDAYS.map((day) => (
                          <SelectItem key={day.id} value={day.id}>
                            {day.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </label>
                )}

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    Time
                  </span>
                  <Input
                    type="time"
                    value={timeLocal}
                    onChange={(e) => setTimeLocal(e.target.value)}
                  />
                </label>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Timezone
                </span>
                <Select value={timezone} onValueChange={setTimezone}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    {timezoneOptions.slice(0, 40).map((tz) => (
                      <SelectItem key={tz} value={tz}>
                        {tz}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Trust mode
                </span>
                <Select
                  value={trustMode}
                  onValueChange={(v) => setTrustMode(v as ScheduleTrustMode)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto_execute">Auto execute</SelectItem>
                    <SelectItem value="confirm_preview">
                      Confirm preview
                    </SelectItem>
                    <SelectItem value="ask_first">Ask first</SelectItem>
                  </SelectContent>
                </Select>
              </label>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
              <div>
                <div className="text-sm text-foreground">Deliver to inbox</div>
                <div className="text-[11px] text-muted-foreground">
                  Get a notification when the run finishes
                </div>
              </div>
              <Switch
                checked={deliverInbox}
                onCheckedChange={setDeliverInbox}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={onCancel} disabled={create.isPending}>
              Cancel
            </Button>
            <Button onClick={() => void handleSubmit()} disabled={create.isPending}>
              {create.isPending ? "Creating…" : "Create automation"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
