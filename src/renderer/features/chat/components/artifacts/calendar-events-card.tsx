import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Link02Icon, User02Icon } from "@hugeicons/core-free-icons";
import { motion } from "framer-motion";
import type { CalendarEventArtifactData } from "@renderer/features/chat/components/types";
import { cn } from "@renderer/lib/utils";

interface CalendarEventsCardProps {
  events: CalendarEventArtifactData[];
  error?: string;
  message?: string;
}

const ROW_MOTION = {
  initial: { opacity: 0, y: 8, scale: 0.985 },
  animate: { opacity: 1, y: 0, scale: 1 },
  transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] as const },
};

export function CalendarEventsCard({
  events,
  error,
  message,
}: CalendarEventsCardProps) {
  const handleJoinMeeting = (url: string) => {
    void window.collabute.shell.openExternal(url);
  };

  if (error) {
    return (
      <p className="px-2 text-[12px] text-muted-foreground">
        {message ?? "Couldn't load calendar events."}
      </p>
    );
  }

  if (events.length === 0) {
    return (
      <p className="px-2 text-[12px] text-muted-foreground">
        No upcoming events found.
      </p>
    );
  }

  return (
    <motion.div
      initial={ROW_MOTION.initial}
      animate={ROW_MOTION.animate}
      transition={ROW_MOTION.transition}
      className="w-full px-1"
    >
      <div className="mb-3 px-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        {events.length} upcoming {events.length === 1 ? "event" : "events"}
      </div>

      <div className="w-full space-y-0 px-1">
        {events.map((event, index) => {
          const isLast = index === events.length - 1;
          const startTimeLabel = formatStartTime(event.startTime);
          const durationLabel = formatDuration(event.startTime, event.endTime);
          const attendeeCount = event.attendees?.length ?? 0;

          return (
            <motion.div
              key={event.id}
              initial={ROW_MOTION.initial}
              animate={ROW_MOTION.animate}
              transition={{
                ...ROW_MOTION.transition,
                delay: index * 0.05,
              }}
              className="group relative flex items-start gap-4 py-2"
            >
              <div className="relative z-10 mt-1.5">
                <div
                  className="flex h-[22px] w-[22px] items-center justify-center rounded-full border border-border bg-muted"
                >
                  <div
                    className={cn(
                      "h-2 w-2 rounded-full",
                      index === 0 ? "bg-accent" : "bg-muted-foreground/50"
                    )}
                  />
                </div>
                {!isLast ? (
                  <div
                    className="absolute left-[11px] top-6 bottom-[-12px] w-px bg-border"
                    aria-hidden
                  />
                ) : null}
              </div>

              <div className="flex w-16 shrink-0 flex-col pt-1.5">
                <span className="text-[12px] font-semibold leading-none text-foreground">
                  {startTimeLabel}
                </span>
                {durationLabel ? (
                  <span className="mt-1 text-[10px] uppercase text-muted-foreground">
                    {durationLabel}
                  </span>
                ) : null}
              </div>

              <div
                className={cn(
                  "flex min-w-0 flex-1 items-center justify-between pt-1.5",
                  !isLast && "border-b border-border/30 pb-3",
                  !isLast && "group-hover:border-border/80 transition-colors"
                )}
              >
                <div className="min-w-0 pr-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="truncate text-[13.5px] font-medium text-foreground">
                      {event.title}
                    </h4>
                    <span
                      className="inline-flex rounded border border-border bg-muted px-1.5 py-0 text-[9px] font-medium uppercase tracking-tight text-muted-foreground"
                    >
                      {getProviderLabel(event.provider)}
                    </span>
                  </div>

                  {attendeeCount > 0 ? (
                    <div className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                      <HugeiconsIcon icon={User02Icon} size={12} />
                      <span>
                        {attendeeCount} attendee{attendeeCount !== 1 ? "s" : ""}
                      </span>
                    </div>
                  ) : null}
                </div>

                {event.meetingUrl ? (
                  <button
                    type="button"
                    onClick={() => handleJoinMeeting(event.meetingUrl!)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-muted text-muted-foreground transition-all hover:scale-105 hover:border-accent hover:bg-accent hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                    aria-label={`Join ${event.title}`}
                  >
                    <HugeiconsIcon icon={Link02Icon} size={16} />
                  </button>
                ) : null}
              </div>
            </motion.div>
          );
        })}
      </div>
    </motion.div>
  );
}

function getProviderLabel(provider?: string): string {
  if (provider === "outlook") return "Outlook";
  if (provider === "google") return "Google";
  return "Calendar";
}

function formatStartTime(startTime: string): string {
  return new Date(startTime).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function formatDuration(startTime: string, endTime: string): string | null {
  const start = new Date(startTime);
  const end = new Date(endTime);
  const diffMins = Math.round((end.getTime() - start.getTime()) / 60000);

  if (diffMins <= 0) return null;
  if (diffMins < 60) return `${diffMins} min`;

  const hours = Math.floor(diffMins / 60);
  const mins = diffMins % 60;
  if (mins === 0) return `${hours} hr`;
  return `${hours} hr ${mins} min`;
}
