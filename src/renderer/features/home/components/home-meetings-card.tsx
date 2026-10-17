import { CalendarIcon, SpinnerGapIcon } from "@renderer/lib/hugeicons";
import { getIntlLocale, t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import type {
  BriefingMeetingItem,
  BriefingMeetingProvider,
} from "../lib/briefing-meeting";
import { formatDuration } from "../lib/day-timeline";

const MAX_ROWS = 5;

const PROVIDER_ASSETS: Partial<
  Record<BriefingMeetingProvider, { src: string; label: string }>
> = {
  "google-meet": { src: "/google-meet-logo.svg", label: "Google Meet" },
  zoom: { src: "/zoom-meeting-logo.svg", label: "Zoom" },
  teams: { src: "/teams-logo.png", label: "Microsoft Teams" },
};

type RowState = "live" | "next" | "upcoming" | "completed";

interface MeetingRowModel {
  meeting: BriefingMeetingItem;
  state: RowState;
  start: Date | null;
  end: Date | null;
}

const formatClock = (date: Date) =>
  date.toLocaleTimeString(getIntlLocale(), {
    hour: "numeric",
    minute: "2-digit",
  });

function parse(value?: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function buildMeetingRows(
  meetings: BriefingMeetingItem[],
  now: Date
): MeetingRowModel[] {
  const upcoming = meetings
    .filter((meeting) => meeting.kind === "upcoming")
    .map((meeting) => ({
      meeting,
      start: parse(meeting.startTime),
      end: parse(meeting.endTime),
    }))
    .filter((row) => !row.end || row.end.getTime() > now.getTime())
    .sort(
      (a, b) =>
        (a.start?.getTime() ?? Number.MAX_SAFE_INTEGER) -
        (b.start?.getTime() ?? Number.MAX_SAFE_INTEGER)
    );

  let nextAssigned = false;
  const rows: MeetingRowModel[] = upcoming.map((row) => {
    let state: RowState = "upcoming";
    if (row.start && row.start.getTime() <= now.getTime()) {
      state = "live";
    } else if (!nextAssigned) {
      state = "next";
      nextAssigned = true;
    }
    return { ...row, state };
  });

  for (const meeting of meetings) {
    if (meeting.kind !== "completed") continue;
    rows.push({
      meeting,
      state: "completed",
      start: parse(meeting.startTime),
      end: null,
    });
  }

  return rows;
}

/** With no video link, a booking or CalDAV source says more than a calendar glyph. */
function fallbackAsset(
  meeting: BriefingMeetingItem
): { src: string; label: string } | undefined {
  if (meeting.booking?.provider === "calendly") {
    return { src: "/calendly-logo.svg", label: "Calendly" };
  }
  if (meeting.booking?.provider === "calcom") {
    return { src: "/calcom-logo.svg", label: "Cal.com" };
  }
  if (meeting.calendarProvider === "caldav") {
    return { src: "/caldav-logo.svg", label: "CalDAV" };
  }
  return undefined;
}

function ProviderTile({ meeting }: { meeting: BriefingMeetingItem }) {
  const asset = PROVIDER_ASSETS[meeting.provider] ?? fallbackAsset(meeting);
  return (
    <span
      className="flex size-7 shrink-0 items-center justify-center rounded-[8px] bg-[#f6f3f8] ring-1 ring-black/5"
      title={asset?.label}
    >
      {asset ? (
        <img src={asset.src} alt="" className="size-[15px] object-contain" />
      ) : (
        <CalendarIcon
          className="size-[15px] text-[#3d3446]"
          strokeWidth={1.7}
          aria-hidden="true"
        />
      )}
    </span>
  );
}

function rowMeta(row: MeetingRowModel, now: Date): React.ReactNode {
  const { meeting, state, start } = row;
  if (state === "completed") {
    switch (meeting.status) {
      case "PROCESSING":
        return (
          <span className="flex items-center gap-1.5">
            <SpinnerGapIcon
              className="size-3 animate-spin"
              strokeWidth={1.8}
              aria-hidden="true"
            />
            {t("Writing up the notes")}
          </span>
        );
      case "TRANSCRIPT_READY":
        return t("Transcript ready");
      case "FAILED":
        return (
          <span className="text-destructive">{t("Couldn't process")}</span>
        );
      default:
        return t("Notes ready");
    }
  }

  if (state === "live") {
    return (
      <span className="flex items-center gap-1.5 text-foreground">
        <span
          className="size-1.5 rounded-full bg-recording"
          aria-hidden="true"
        />
        {t("Happening now")}
      </span>
    );
  }

  const parts: string[] = [];
  if (meeting.prep) parts.push(t("Prep is ready"));
  if (meeting.booking) {
    parts.push(
      meeting.booking.eventTypeName?.trim() ||
        t("Booked via {source}", {
          source: meeting.booking.provider === "calcom" ? "Cal.com" : "Calendly",
        })
    );
  }
  if (start && !isSameDay(start, now)) {
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    parts.push(
      isSameDay(start, tomorrow)
        ? t("Tomorrow")
        : start.toLocaleDateString(getIntlLocale(), { weekday: "long" })
    );
  } else if (state === "next" && start) {
    const minutes = Math.max(
      1,
      Math.round((start.getTime() - now.getTime()) / 60000)
    );
    parts.push(t("in {duration}", { duration: formatDuration(minutes) }));
  }
  const text = parts.filter(Boolean).join(" · ");
  if (!text) return PROVIDER_ASSETS[meeting.provider]?.label ?? t("Calendar");
  return meeting.prep ? <span className="text-lavender">{text}</span> : text;
}

interface HomeMeetingsCardProps {
  meetings: BriefingMeetingItem[];
  now: Date;
  onOpen?: (meeting: BriefingMeetingItem) => void;
  className?: string;
}

export function HomeMeetingsCard({
  meetings,
  now,
  onOpen,
  className,
}: HomeMeetingsCardProps) {
  const rows = buildMeetingRows(meetings, now);
  const visible = rows.slice(0, MAX_ROWS);
  const hiddenCount = rows.length - visible.length;

  return (
    <section
      aria-label={t("Meetings")}
      className={cn(
        "overflow-hidden rounded-[18px] border border-border bg-card",
        className
      )}
    >
      <header className="flex items-center justify-between px-[18px] pb-2 pt-4">
        <h2 className="text-eyebrow">{t("Meetings")}</h2>
        <span className="text-xs text-muted-foreground">
          {t("Next 24 hours")}
        </span>
      </header>

      {visible.length === 0 ? (
        <div className="px-[18px] pb-5 pt-2">
          <p className="font-display text-[19px] leading-snug tracking-[-0.015em] text-foreground">
            {t("A clear calendar.")}
          </p>
          <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
            {t("No meetings in the next 24 hours.")}
          </p>
        </div>
      ) : (
        <ul>
          {visible.map((row) => {
            const time =
              row.state === "completed"
                ? row.start
                  ? formatClock(row.start)
                  : t("Earlier")
                : row.start
                  ? formatClock(row.start)
                  : "—";
            return (
              <li
                key={`${row.meeting.kind}:${row.meeting.id}`}
                className="border-t border-border first:border-t-0"
              >
                <button
                  type="button"
                  onClick={() => onOpen?.(row.meeting)}
                  aria-label={t("Open {title}", { title: row.meeting.title })}
                  className={cn(
                    "grid w-full grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-3 px-[18px] py-3 text-start outline-none transition-colors duration-[var(--motion-fast)] hover:bg-foreground/[0.025] focus-visible:bg-foreground/[0.04]",
                    (row.state === "next" || row.state === "live") &&
                      "bg-[linear-gradient(90deg,color-mix(in_srgb,var(--accent)_10%,transparent),transparent_75%)] rtl:bg-[linear-gradient(270deg,color-mix(in_srgb,var(--accent)_10%,transparent),transparent_75%)]"
                  )}
                >
                  <span
                    className={cn(
                      "font-mono text-xs tabular-nums",
                      row.state === "completed"
                        ? "text-muted-foreground/70"
                        : "text-muted-foreground"
                    )}
                  >
                    {time}
                  </span>
                  <span className="min-w-0">
                    <span
                      dir="auto"
                      className={cn(
                        "block truncate text-[13.5px] font-medium leading-5 tracking-[-0.005em]",
                        row.state === "completed"
                          ? "text-foreground/80"
                          : "text-foreground"
                      )}
                    >
                      {row.meeting.title}
                    </span>
                    <span className="mt-0.5 block truncate text-xs leading-[18px] text-muted-foreground">
                      {rowMeta(row, now)}
                    </span>
                  </span>
                  <ProviderTile meeting={row.meeting} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {hiddenCount > 0 ? (
        <p className="border-t border-border px-[18px] py-2.5 text-xs text-muted-foreground">
          {t("{count} more coming up", { count: hiddenCount })}
        </p>
      ) : null}
    </section>
  );
}
