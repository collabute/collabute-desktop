import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Calendar01Icon, SquareArrowUp01Icon, User02Icon } from "@hugeicons/core-free-icons";
import { motion } from "framer-motion";
import type { CalendarEventArtifactData } from "../types";

const CARD_CLASS =
  "rounded-2xl border border-border/60 bg-card/90 p-4 shadow-sm shadow-black/5";

interface CalendarEventsCardProps {
  events: CalendarEventArtifactData[];
  error?: string;
  message?: string;
}

export function CalendarEventsCard({ events, error, message }: CalendarEventsCardProps) {
  const handleJoinMeeting = (url: string) => {
    // Open meeting URL in OS default browser
    window.collabute.shell.openExternal(url);
  };

  const getProviderLabel = (provider?: string): string =>
    provider === "outlook" ? "Outlook" : provider === "google" ? "Google" : "Calendar";

  const formatEventTime = (startTime: string, endTime: string): string => {
    const start = new Date(startTime);
    const end = new Date(endTime);
    const now = new Date();

    const isToday = start.toDateString() === now.toDateString();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const isTomorrow = start.toDateString() === tomorrow.toDateString();

    const timeStr = start.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });

    const endTimeStr = end.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });

    const dayPrefix = isToday
      ? "Today"
      : isTomorrow
        ? "Tomorrow"
        : start.toLocaleDateString("en-US", {
            weekday: "short",
            month: "short",
            day: "numeric",
          });

    return `${dayPrefix} at ${timeStr} - ${endTimeStr}`;
  };

  if (error) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className={CARD_CLASS}
      >
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
          <HugeiconsIcon icon={Calendar01Icon} className="shrink-0 transition-colors" />
          <span>Upcoming Events</span>
        </div>
        <p className="text-sm text-muted-foreground">
          {message ?? "Couldn't load calendar events."}
        </p>
      </motion.div>
    );
  }

  if (events.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className={CARD_CLASS}
      >
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
          <HugeiconsIcon icon={Calendar01Icon} className="shrink-0 transition-colors" />
          <span>Upcoming Events</span>
        </div>
        <p className="text-sm text-muted-foreground">
          No upcoming events found.
        </p>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className={`${CARD_CLASS} mb-2`}
    >
      <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
        <HugeiconsIcon icon={Calendar01Icon} className="shrink-0 transition-colors" />
        <span>Upcoming Events</span>
        <span className="ml-auto bg-muted px-1.5 py-0.5 rounded text-muted-foreground">
          {events.length}
        </span>
      </div>

      <div className="space-y-3">
        {events.map((event, index) => (
          <motion.div
            key={event.id}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.2, delay: index * 0.05 }}
            className="flex items-start justify-between gap-3 rounded-xl border border-transparent p-2 transition-colors hover:border-border/50 hover:bg-muted/45"
          >
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground truncate">
                {event.title}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {formatEventTime(event.startTime, event.endTime)}
              </p>
              <div className="mt-1 inline-flex rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                {getProviderLabel(event.provider)}
              </div>
              {event.attendees?.length > 0 && (
                <div className="flex items-center gap-1 mt-1 text-xs text-muted-foreground">
                  <HugeiconsIcon icon={User02Icon} className="shrink-0 transition-colors" />
                  <span>
                    {event.attendees.length} attendee
                    {event.attendees.length !== 1 ? "s" : ""}
                  </span>
                </div>
              )}
            </div>

            {event.meetingUrl && (
              <button
                type="button"
                onClick={() => handleJoinMeeting(event.meetingUrl!)}
                className="flex shrink-0 items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-accent/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
              >
                <HugeiconsIcon icon={SquareArrowUp01Icon} className="shrink-0 transition-colors" />
                Join
              </button>
            )}
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}
