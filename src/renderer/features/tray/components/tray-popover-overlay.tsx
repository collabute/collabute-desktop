import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Calendar01Icon,
  Cancel01Icon,
  Home01Icon,
  RotateClockwiseIcon,
  Settings02Icon,
  Video02Icon,
} from "@hugeicons/core-free-icons";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import type {
  CalendarEvent,
  RecordingState,
  TeamMember,
  UiPreferences,
  UpdateStatus,
} from "@shared/types";
import {
  formatEventDateLabel,
  formatRelativeTimeUntil,
  formatTimeRange,
} from "@shared/lib/format-time";
import { buildUpcomingParticipantPreviews } from "@renderer/features/meetings/lib/upcoming-meeting";

type EventGroup = {
  label: string;
  events: CalendarEvent[];
};

const defaultUpdateStatus: UpdateStatus = { status: "idle" };

function groupEvents(events: CalendarEvent[], now: number): EventGroup[] {
  const currentDate = new Date(now);
  const groups = new Map<string, CalendarEvent[]>();

  for (const event of events) {
    const label = formatEventDateLabel(event.startTime, currentDate);
    const existing = groups.get(label) ?? [];
    existing.push(event);
    groups.set(label, existing);
  }

  return Array.from(groups.entries()).map(([label, groupedEvents]) => ({
    label,
    events: groupedEvents,
  }));
}

function ActionRow({
  icon,
  label,
  detail,
  onClick,
  disabled = false,
  trailing,
}: {
  icon: ComponentProps<typeof HugeiconsIcon>["icon"];
  label: string;
  detail?: string;
  onClick: () => void;
  disabled?: boolean;
  trailing?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="group flex w-full items-center gap-1.5 rounded-[10px] px-1 py-1.5 text-left transition-colors duration-150 hover:bg-white/[0.09] active:bg-white/[0.12] disabled:opacity-60"
    >
      <div className="flex h-5 w-5 shrink-0 items-center justify-center text-white/65 transition-colors group-hover:text-white">
        <HugeiconsIcon icon={icon} size={14} strokeWidth={1.8} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[12px] font-medium text-white transition-colors group-hover:text-white">
          {label}
        </div>
        {detail ? (
          <div className="truncate text-[10px] text-white/45">{detail}</div>
        ) : null}
      </div>
      {trailing}
    </button>
  );
}

export function TrayPopoverOverlay() {
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [recording, setRecording] = useState<RecordingState | null>(null);
  const [preferences, setPreferences] = useState<UiPreferences | null>(null);
  const [updateStatus, setUpdateStatus] =
    useState<UpdateStatus>(defaultUpdateStatus);
  const [version, setVersion] = useState<string>("");
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [openingEventId, setOpeningEventId] = useState<string | null>(null);
  const [isCheckingForUpdates, setIsCheckingForUpdates] = useState(false);
  const [clock, setClock] = useState(() => Date.now());

  const refreshSnapshot = useCallback(async () => {
    const [
      nextEvents,
      nextRecording,
      nextPreferences,
      nextUpdateStatus,
      nextVersion,
      nextMembers,
    ] = await Promise.all([
      window.collabute.calendar.getEvents(48).catch(() => []),
      window.collabute.recording.getState().catch(() => null),
      window.collabute.ui.getPreferences().catch(() => null),
      window.collabute.updates.getStatus().catch(() => defaultUpdateStatus),
      window.collabute.app.getVersion().catch(() => ""),
      window.collabute.team.listMembers().catch(() => []),
    ]);

    setEvents(
      [...nextEvents]
        .filter((event) => new Date(event.endTime).getTime() > Date.now())
        .sort(
          (left, right) =>
            new Date(left.startTime).getTime() -
            new Date(right.startTime).getTime()
        )
    );
    setRecording(nextRecording);
    setPreferences(nextPreferences);
    setUpdateStatus(nextUpdateStatus);
    setVersion(nextVersion);
    setTeamMembers(nextMembers);
    setClock(Date.now());
  }, []);

  useEffect(() => {
    void refreshSnapshot();

    const unsubRecording = window.collabute.recording.onStateChanged((next) => {
      setRecording(next);
      setClock(Date.now());
    });
    const unsubUpdates = window.collabute.updates.onStatusChanged((next) => {
      setUpdateStatus(next);
    });
    const onFocus = () => {
      void refreshSnapshot();
    };
    const interval = window.setInterval(() => {
      setClock(Date.now());
    }, 30_000);

    window.addEventListener("focus", onFocus);

    return () => {
      unsubRecording();
      unsubUpdates();
      window.removeEventListener("focus", onFocus);
      window.clearInterval(interval);
    };
  }, [refreshSnapshot]);

  const isRecording =
    recording?.status === "starting" ||
    recording?.status === "recording" ||
    recording?.status === "paused" ||
    recording?.status === "stopping";
  const groupedEvents = useMemo(
    () => groupEvents(events.slice(0, 6), clock),
    [events, clock]
  );

  const updateDetail =
    updateStatus.status === "checking"
      ? "Checking for updates"
      : updateStatus.status === "available"
        ? updateStatus.version
          ? `Version ${updateStatus.version} available`
          : "Update available"
        : updateStatus.status === "downloading"
          ? "Downloading update"
          : updateStatus.status === "downloaded"
            ? "Ready to install"
            : updateStatus.status === "error"
              ? updateStatus.error || "Update check failed"
              : "Latest version";

  const handleOpenMeeting = useCallback(
    async (event: CalendarEvent) => {
      setOpeningEventId(event.id);

      try {
        const ensuredMeeting =
          await window.collabute.meetings.ensureFromCalendarEvent({
            eventId: event.id,
            title: event.title,
            startTime: event.startTime,
            endTime: event.endTime,
            meetingUrl: event.meetingUrl,
          });

        const participantsPreview = buildUpcomingParticipantPreviews(
          event.attendees,
          teamMembers
        );

        await window.collabute.tray.openMeeting({
          meetingId: ensuredMeeting.meetingId,
          upcomingContext: {
            meetingId: ensuredMeeting.meetingId,
            meetingUrl: event.meetingUrl,
            startTime: event.startTime,
            endTime: event.endTime,
            participantCount: Math.max(
              event.attendees.length,
              participantsPreview.length
            ),
            participantsPreview,
          },
        });
      } finally {
        setOpeningEventId((current) => (current === event.id ? null : current));
      }
    },
    [teamMembers]
  );

  const handleCheckForUpdates = useCallback(async () => {
    setIsCheckingForUpdates(true);
    try {
      const next = await window.collabute.updates.check();
      setUpdateStatus(next);
    } finally {
      setIsCheckingForUpdates(false);
    }
  }, []);

  const handleToggleHideToTray = useCallback(async () => {
    const next = await window.collabute.ui.setPreferences({
      hideToTrayOnClose: !(preferences?.hideToTrayOnClose ?? true),
    });
    setPreferences(next);
  }, [preferences]);

  useEffect(() => {
    const node = contentRef.current;
    if (!node) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      const measuredHeight = Math.ceil(node.getBoundingClientRect().height);
      void window.collabute.tray.resizePopover(measuredHeight);
    });

    return () => {
      window.cancelAnimationFrame(frame);
    };
  }, [events, isRecording, preferences, updateStatus, version]);

  return (
    <div
      ref={contentRef}
      className="flex w-full flex-col overflow-hidden rounded-[20px] bg-black text-white "
      style={{
        fontFamily: "-apple-system, BlinkMacSystemFont, Inter, sans-serif",
      }}
    >
      <div className="px-2 py-2">
        <div className="space-y-1">
          {isRecording ? (
            <div className="px-1 py-1.5">
              <div className="flex items-start gap-1.5">
                <div className="mt-0.5 h-2 w-2 rounded-full bg-red-400 shadow-[0_0_0_3px_rgba(248,113,113,0.12)]" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-semibold text-white">
                    {recording?.meetingName?.trim() || "Recording in progress"}
                  </div>
                  <div className="mt-0.5 text-[10px] text-white/55">
                    Live recording
                  </div>
                </div>
              </div>
              <div className="mt-2">
                <ActionRow
                  icon={Video02Icon}
                  label="Stop Recording"
                  detail="End the current recording"
                  onClick={() => {
                    void window.collabute.recording.stop();
                  }}
                />
              </div>
            </div>
          ) : null}

          <div className="first:border-t-0 first:pt-0">
            {groupedEvents.length === 0 ? (
              <div className="px-1 py-2">
                <div className="flex items-start gap-1.5">
                  <div className="flex h-7 w-7 items-center justify-center text-white/60">
                    <HugeiconsIcon
                      icon={Calendar01Icon}
                      size={15}
                      strokeWidth={1.8}
                    />
                  </div>
                  <div>
                    <div className="text-[12px] font-medium text-white">
                      No upcoming meetings
                    </div>
                    <div className="mt-0.5 text-[10px] text-white/45">
                      Your next calendar events will show up here.
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              groupedEvents.map((group) => (
                <div key={group.label} className="pb-1 last:pb-0">
                  <div className="px-1 pb-1 pt-1.5 text-[10px] font-medium text-white/35">
                    {group.label}
                  </div>
                  <div className="space-y-1">
                    {group.events.map((event) => (
                      <button
                        key={event.id}
                        type="button"
                        onClick={() => {
                          void handleOpenMeeting(event);
                        }}
                        disabled={openingEventId === event.id}
                        className="group flex w-full items-start gap-1.5 rounded-[10px] px-1 py-1.5 text-left transition-colors duration-150 hover:bg-white/[0.09] active:bg-white/[0.12] disabled:opacity-60"
                      >
                        <div className="flex h-5 w-5 shrink-0 items-center justify-center text-white/62 transition-colors group-hover:text-white">
                          <HugeiconsIcon
                            icon={Calendar01Icon}
                            size={14}
                            strokeWidth={1.8}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="truncate text-[12px] font-medium text-white transition-colors group-hover:text-white">
                              {event.title || "Untitled meeting"}
                            </div>
                            <div className="shrink-0 text-[10px] text-white/40">
                              {formatRelativeTimeUntil(event.startTime)}
                            </div>
                          </div>
                          <div className="mt-0.5 truncate text-[10px] text-white/45">
                            {formatTimeRange(event.startTime, event.endTime)}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-white/8 pt-2">
            <ActionRow
              icon={Home01Icon}
              label="Open Collabute"
              onClick={() => {
                void window.collabute.window.show();
              }}
            />
            <ActionRow
              icon={Settings02Icon}
              label="Settings"
              onClick={() => {
                void window.collabute.tray.openSettings("profile");
              }}
            />
          </div>

          <div className="border-t border-white/8 pt-2">
            <div className="px-1 pb-1 pt-0.5 text-[10px] text-white/35">
              Collabute v{version || "-"}
            </div>
            <ActionRow
              icon={RotateClockwiseIcon}
              label="Check for Updates"
              detail={updateDetail}
              onClick={() => {
                void handleCheckForUpdates();
              }}
              disabled={
                isCheckingForUpdates || updateStatus.status === "checking"
              }
              trailing={
                updateStatus.status === "available" ? (
                  <span className="rounded-full bg-emerald-400/15 px-1.5 py-0.5 text-[9px] font-medium text-emerald-300">
                    New
                  </span>
                ) : null
              }
            />
          </div>

          <div className="border-t border-white/8 pt-2">
            <ActionRow
              icon={Cancel01Icon}
              label="Hide to Tray on Close"
              detail="Keep the app running when the window closes"
              onClick={() => {
                void handleToggleHideToTray();
              }}
              trailing={
                <div
                  className={`flex h-4.5 w-8 shrink-0 items-center rounded-full p-0.5 transition ${(preferences?.hideToTrayOnClose ?? true) ? "bg-emerald-500/70" : "bg-white/15"}`}
                >
                  <div
                    className={`h-3.5 w-3.5 rounded-full bg-white transition ${(preferences?.hideToTrayOnClose ?? true) ? "translate-x-4" : "translate-x-0"}`}
                  />
                </div>
              }
            />
            <ActionRow
              icon={Cancel01Icon}
              label="Quit"
              onClick={() => {
                void window.collabute.app.quit();
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
