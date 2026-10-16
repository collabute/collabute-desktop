import { useId, useState } from "react";
import {
  ArrowDown01Icon,
  ArrowRight01Icon,
  ArrowUpRight01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { formatNumber, t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import { Button } from "@renderer/components/ui/button";
import { useCalendarEvents } from "@renderer/features/meetings/hooks/use-calendar-queries";
import type { BookingProvider, CalendarEventBooking } from "@shared/types";

const BOOKING_SOURCES: Record<
  BookingProvider,
  { label: string; logoSrc: string }
> = {
  calendly: { label: "Calendly", logoSrc: "/calendly-logo.svg" },
  calcom: { label: "Cal.com", logoSrc: "/calcom-logo.svg" },
};

export function bookingSourceLabel(provider: BookingProvider): string {
  return BOOKING_SOURCES[provider]?.label ?? provider;
}

export function bookingSourceLogo(provider: BookingProvider): string {
  return BOOKING_SOURCES[provider]?.logoSrc ?? "/caldav-logo.svg";
}

export function isCanceledBooking(booking: CalendarEventBooking): boolean {
  return /cancel/i.test(booking.status);
}

/** "Jane Doe", "Jane Doe and Sam", "Jane Doe and 2 others". */
export function formatBookingInvitees(
  booking: Pick<CalendarEventBooking, "invitees">
): string | null {
  // Older meeting-service builds may leave the arrays out.
  const names = (booking.invitees ?? [])
    .map((invitee) => invitee.name?.trim() || invitee.email.trim())
    .filter(Boolean);
  if (names.length === 0) return null;
  if (names.length === 1) return names[0];
  if (names.length === 2) {
    return t("{first} and {second}", { first: names[0], second: names[1] });
  }
  return t("{first} and {count} others", {
    first: names[0],
    count: formatNumber(names.length - 1),
  });
}

/** Only http(s) links from the booking provider become buttons. */
function safeBookingUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

interface CalendarBookingDetailsProps {
  booking: CalendarEventBooking;
  className?: string;
}

/**
 * What a Calendly / Cal.com booking adds to a meeting: the event type, who
 * booked, their form answers, and links to reschedule or cancel.
 */
export function CalendarBookingDetails({
  booking,
  className,
}: CalendarBookingDetailsProps) {
  const answersId = useId();
  const [answersOpen, setAnswersOpen] = useState(false);
  const source = bookingSourceLabel(booking.provider);
  const invitees = formatBookingInvitees(booking);
  const canceled = isCanceledBooking(booking);
  const answers = (booking.formAnswers ?? []).filter(
    (entry) => entry.question.trim() && entry.answer.trim()
  );
  const rescheduleUrl = canceled ? null : safeBookingUrl(booking.rescheduleUrl);
  const cancelUrl = canceled ? null : safeBookingUrl(booking.cancelUrl);

  return (
    <section
      aria-label={t("Booking details")}
      className={cn(
        "rounded-md bg-background px-3 py-3 shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--border)_28%,transparent)]",
        className
      )}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card py-0.5 pe-2 ps-1 text-[11px] font-medium text-muted-foreground">
          <img
            src={bookingSourceLogo(booking.provider)}
            alt=""
            className="size-3.5 rounded-full object-contain"
          />
          {t("Booked via {source}", { source })}
        </span>
        {booking.eventTypeName?.trim() ? (
          <span
            dir="auto"
            className="min-w-0 truncate text-[13px] font-medium text-foreground"
          >
            {booking.eventTypeName.trim()}
          </span>
        ) : null}
        {canceled ? (
          <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[10.5px] font-medium text-destructive">
            {t("Canceled")}
          </span>
        ) : null}
      </div>

      {invitees ? (
        <p dir="auto" className="mt-2 text-xs text-muted-foreground">
          {t("Booked by {names}", { names: invitees })}
        </p>
      ) : null}

      {answers.length > 0 ? (
        <div className="mt-2">
          <button
            type="button"
            aria-expanded={answersOpen}
            aria-controls={answersId}
            onClick={() => setAnswersOpen((current) => !current)}
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:text-foreground"
          >
            <HugeiconsIcon
              icon={answersOpen ? ArrowDown01Icon : ArrowRight01Icon}
              className={cn(
                "size-3.5",
                !answersOpen && "rtl:-scale-x-100"
              )}
              aria-hidden="true"
            />
            {t("Booking answers ({count})", {
              count: formatNumber(answers.length),
            })}
          </button>
          {answersOpen ? (
            <dl
              id={answersId}
              className="mt-2 space-y-2 border-s border-border ps-3"
            >
              {answers.map((entry, index) => (
                <div key={`${index}:${entry.question}`}>
                  <dt dir="auto" className="text-[11.5px] text-muted-foreground">
                    {entry.question}
                  </dt>
                  <dd
                    dir="auto"
                    className="mt-0.5 whitespace-pre-wrap text-[13px] leading-5 text-foreground"
                  >
                    {entry.answer}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      ) : null}

      {rescheduleUrl || cancelUrl ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {rescheduleUrl ? (
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() =>
                void window.collabute.shell.openExternal(rescheduleUrl)
              }
            >
              {t("Reschedule")}
              <HugeiconsIcon
                icon={ArrowUpRight01Icon}
                className="rtl:-scale-x-100"
                aria-hidden="true"
              />
            </Button>
          ) : null}
          {cancelUrl ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="text-muted-foreground"
              onClick={() => void window.collabute.shell.openExternal(cancelUrl)}
            >
              {t("Cancel booking")}
              <HugeiconsIcon
                icon={ArrowUpRight01Icon}
                className="rtl:-scale-x-100"
                aria-hidden="true"
              />
            </Button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/** Looks up the meeting's calendar event and shows its booking, if any. */
export function MeetingBookingSlot({
  calendarEventId,
}: {
  calendarEventId: string | null;
}) {
  const { data: events } = useCalendarEvents(168, {
    enabled: Boolean(calendarEventId),
  });
  if (!calendarEventId) return null;
  const booking = events?.find((event) => event.id === calendarEventId)
    ?.booking;
  if (!booking) return null;
  return <CalendarBookingDetails booking={booking} className="mb-5" />;
}
