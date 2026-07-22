import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { CheckmarkCircle01Icon, SquareArrowUp01Icon } from "@hugeicons/core-free-icons";
import { motion } from "framer-motion";
import { Card, CardContent } from "@renderer/components/ui/card";
import { Button } from "@renderer/components/ui/button";

interface CalendarEventSuccessCardProps {
  event?: {
    id?: string;
    htmlLink?: string;
    webLink?: string;
    summary?: string;
    subject?: string;
    start?: { dateTime?: string; date?: string };
    end?: { dateTime?: string; date?: string };
  };
  action?: "create" | "update";
  provider?: "google" | "outlook";
}

function formatEventTime(
  start?: { dateTime?: string; date?: string },
  end?: { dateTime?: string; date?: string }
): string {
  const startStr = start?.dateTime ?? start?.date;
  const endStr = end?.dateTime ?? end?.date;
  if (!startStr || !endStr) return "";
  try {
    const s = new Date(startStr);
    const e = new Date(endStr);
    if (isNaN(s.getTime()) || isNaN(e.getTime())) return "";
    return `${s.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    })} – ${e.toLocaleString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    })}`;
  } catch {
    return "";
  }
}

export function CalendarEventSuccessCard({
  event,
  action = "create",
  provider = "outlook",
}: CalendarEventSuccessCardProps) {
  const openCalendar = (url: string) => {
    window.collabute.shell.openExternal(url);
  };

  const timeStr = formatEventTime(event?.start, event?.end);
  const label = action === "update" ? "Event updated" : "Event created";
  const calendarUrl = event?.webLink ?? event?.htmlLink;
  const calendarLabel =
    provider === "google" ? "View in Google Calendar" : "View in Outlook Calendar";

  return (
    <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="border-success/30 bg-success/10 border py-0 overflow-hidden">
        <CardContent className="p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-success">
            <HugeiconsIcon icon={CheckmarkCircle01Icon} className="shrink-0 transition-colors" />
            <span>{label}</span>
          </div>

          <div className="text-sm">
            <p className="font-medium text-foreground">
              {event?.subject ?? event?.summary ?? "Calendar event"}
            </p>
            {timeStr && (
              <p className="text-xs text-muted-foreground mt-0.5">{timeStr}</p>
            )}
          </div>

          {calendarUrl && (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => openCalendar(calendarUrl)}
              className="text-success transition-colors hover:text-success/80"
            >
              {calendarLabel}
              <HugeiconsIcon icon={SquareArrowUp01Icon} />
            </Button>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
