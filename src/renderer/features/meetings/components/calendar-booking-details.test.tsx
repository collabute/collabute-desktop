import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { CalendarEventBooking } from "@shared/types";
import {
  CalendarBookingDetails,
  formatBookingInvitees,
  isCanceledBooking,
} from "./calendar-booking-details";

function booking(
  overrides: Partial<CalendarEventBooking> = {}
): CalendarEventBooking {
  return {
    provider: "calendly",
    bookingId: "bk_1",
    eventTypeName: "30 Minute Intro",
    status: "active",
    invitees: [{ name: "Jane Doe", email: "jane@acme.com", timezone: null }],
    formAnswers: [
      { question: "What should we cover?", answer: "Pricing and rollout" },
    ],
    rescheduleUrl: "https://calendly.com/reschedulings/abc",
    cancelUrl: "https://calendly.com/cancellations/abc",
    ...overrides,
  };
}

describe("formatBookingInvitees", () => {
  it("names one, two, or many invitees and falls back to email", () => {
    expect(formatBookingInvitees(booking())).toBe("Jane Doe");
    expect(
      formatBookingInvitees(
        booking({
          invitees: [
            { name: "Jane Doe", email: "jane@acme.com", timezone: null },
            { name: null, email: "sam@acme.com", timezone: null },
          ],
        })
      )
    ).toBe("Jane Doe and sam@acme.com");
    expect(
      formatBookingInvitees(
        booking({
          invitees: [
            { name: "A", email: "a@x.com", timezone: null },
            { name: "B", email: "b@x.com", timezone: null },
            { name: "C", email: "c@x.com", timezone: null },
          ],
        })
      )
    ).toBe("A and 2 others");
    expect(formatBookingInvitees(booking({ invitees: [] }))).toBeNull();
  });
});

describe("CalendarBookingDetails", () => {
  it("shows the source, event type, invitee, answers toggle, and links", () => {
    const html = renderToStaticMarkup(
      <CalendarBookingDetails booking={booking()} />
    );

    expect(html).toContain("Booked via Calendly");
    expect(html).toContain("30 Minute Intro");
    expect(html).toContain("Booked by Jane Doe");
    expect(html).toContain("Booking answers (1)");
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("Pricing and rollout");
    expect(html).toContain("Reschedule");
    expect(html).toContain("Cancel booking");
  });

  it("hides reschedule and cancel for a canceled Cal.com booking", () => {
    const canceled = booking({
      provider: "calcom",
      status: "CANCELLED",
      formAnswers: [],
    });
    expect(isCanceledBooking(canceled)).toBe(true);

    const html = renderToStaticMarkup(
      <CalendarBookingDetails booking={canceled} />
    );
    expect(html).toContain("Booked via Cal.com");
    expect(html).toContain("Canceled");
    expect(html).not.toContain("Reschedule");
    expect(html).not.toContain("Booking answers");
  });

  it("drops links that are not http(s)", () => {
    const html = renderToStaticMarkup(
      <CalendarBookingDetails
        booking={booking({
          rescheduleUrl: "javascript:alert(1)",
          cancelUrl: null,
        })}
      />
    );
    expect(html).not.toContain("Reschedule");
    expect(html).not.toContain("Cancel booking");
  });
});
