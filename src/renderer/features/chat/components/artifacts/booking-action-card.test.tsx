import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { BookingActionPreviewArtifactData } from "@renderer/features/chat/components/types";
import {
  BookingActionCard,
  BookingRescheduleLinkCard,
  buildSchedulingLinkFallbackMessage,
} from "./booking-action-card";

const confirm = async () => ({ success: true });

function preview(
  overrides: Partial<BookingActionPreviewArtifactData> = {}
): BookingActionPreviewArtifactData {
  return {
    type: "booking_action_preview",
    pendingId: "pending-booking-1",
    requiresConfirmation: true,
    action: "create_scheduling_link",
    provider: "calendly",
    destructive: false,
    eventTypeName: "30 Minute Intro",
    singleUse: true,
    ...overrides,
  };
}

function render(data: BookingActionPreviewArtifactData, withFollowUp = true) {
  return renderToStaticMarkup(
    <BookingActionCard
      data={data}
      onConfirm={confirm}
      onSendFollowUp={withFollowUp ? () => {} : undefined}
    />
  );
}

describe("BookingActionCard previews", () => {
  it("shows a scheduling link preview with the single-use note", () => {
    const html = render(preview());
    expect(html).toContain("Create scheduling link");
    expect(html).toContain("Calendly");
    expect(html).toContain("/calendly-logo.svg");
    expect(html).toContain("30 Minute Intro");
    expect(html).toContain("Single-use link: works for one booking");
    expect(html).toContain("Needs approval");
    expect(html).toContain("Create link");
  });

  it("shows the invitee, guests, and their time zone for a booking", () => {
    const html = render(
      preview({
        action: "book_meeting",
        provider: "calcom",
        startTime: "2026-10-21T15:00:00.000Z",
        endTime: "2026-10-21T15:30:00.000Z",
        timeZone: "Pacific/Kiritimati",
        invitee: { name: "Jane Doe", email: "jane@acme.com" },
        guests: ["sam@acme.com"],
      })
    );
    expect(html).toContain("Book meeting");
    expect(html).toContain("Cal.com");
    expect(html).toContain("With Jane Doe (jane@acme.com)");
    expect(html).toContain("Their time:");
    expect(html).toContain("Pacific/Kiritimati");
    expect(html).toContain("sam@acme.com");
  });

  it("styles cancel as destructive with the reason and a keep option", () => {
    const html = render(
      preview({
        action: "cancel",
        destructive: true,
        bookingTitle: "Intro with Jane",
        currentStartTime: "2026-10-21T15:00:00.000Z",
        reason: "Double booked",
      })
    );
    expect(html).toContain("Intro with Jane");
    expect(html).toContain("Cancel this booking?");
    expect(html).toContain("Reason: Double booked");
    expect(html).toContain("Keep booking");
    expect(html).toContain("bg-destructive/10");
  });

  it("shows the current and new time for a Cal.com reschedule", () => {
    const html = render(
      preview({
        action: "reschedule",
        provider: "calcom",
        bookingTitle: "Intro with Jane",
        currentStartTime: "2026-10-21T15:00:00.000Z",
        startTime: "2026-10-22T15:00:00.000Z",
        endTime: "2026-10-22T15:30:00.000Z",
      })
    );
    expect(html).toContain("Reschedule booking");
    expect(html).toContain("Currently ");
    expect(html).toContain("Move to ");
  });
});

describe("BookingActionCard states", () => {
  it("announces the executing state", () => {
    const html = render(preview({ confirmationState: "executing" }));
    expect(html).toContain("Creating the link…");
  });

  it("shows the scheduling URL with Copy and Open once created", () => {
    const html = render(
      preview({
        confirmationState: "done",
        confirmationResult: {
          type: "booking_executed",
          action: "create_scheduling_link",
          provider: "calendly",
          schedulingUrl: "https://calendly.com/d/abc-123",
          singleUse: true,
          message: "Here's your link.",
        },
      })
    );
    expect(html).toContain("https://calendly.com/d/abc-123");
    expect(html).toContain("Copy link");
    expect(html).toContain("Open");
  });

  it("never renders a non-http(s) scheduling URL", () => {
    const html = render(
      preview({
        confirmationState: "done",
        confirmationResult: {
          type: "booking_executed",
          action: "create_scheduling_link",
          provider: "calendly",
          schedulingUrl: "javascript:alert(1)",
          singleUse: true,
          message: "Here's your link.",
        },
      })
    );
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("Copy link");
  });

  it("shows the booked time and meeting link after booking", () => {
    const html = render(
      preview({
        action: "book_meeting",
        confirmationState: "done",
        confirmationResult: {
          type: "booking_executed",
          action: "book_meeting",
          provider: "calendly",
          externalBookingId: "ext-1",
          message: "Booked.",
          booking: {
            bookingId: "bk_1",
            provider: "calendly",
            title: "Intro with Jane",
            status: "active",
            startTime: "2026-10-21T15:00:00.000Z",
            endTime: "2026-10-21T15:30:00.000Z",
            meetingUrl: "https://zoom.us/j/123",
            rescheduleUrl: null,
            cancelUrl: null,
          },
        },
      })
    );
    expect(html).toContain("Intro with Jane");
    expect(html).toContain("Booked for ");
    expect(html).toContain("Open meeting link");
  });

  it("says Cancelled after a cancel", () => {
    const html = render(
      preview({
        action: "cancel",
        bookingTitle: "Intro with Jane",
        confirmationState: "done",
        confirmationResult: {
          type: "booking_executed",
          action: "cancel",
          provider: "calendly",
          cancelled: true,
          booking: null,
          message: "The booking is cancelled.",
        },
      })
    );
    expect(html).toContain("Cancelled");
    expect(html).toContain("Intro with Jane");
  });

  it("offers the scheduling-link fallback when booking needs a paid plan", () => {
    const html = render(
      preview({
        action: "book_meeting",
        confirmationState: "cancelled",
        confirmationError: "Calendly needs a paid plan to book directly.",
        confirmationResult: {
          type: "booking_executed",
          action: "book_meeting",
          provider: "calendly",
          code: "plan_required",
          error: "Calendly needs a paid plan to book directly.",
          disabled: true,
          fallback: "create_scheduling_link",
        },
      })
    );
    expect(html).toContain("Calendly needs a paid plan to book directly.");
    expect(html).toContain("Send a scheduling link instead");
  });

  it("offers the fallback when the preview was refused up front", () => {
    const html = render({
      type: "booking_action_preview",
      error: "Booking directly needs a paid Calendly plan.",
      provider: "calendly",
      fallback: "create_scheduling_link",
    });
    expect(html).toContain("Booking directly needs a paid Calendly plan.");
    expect(html).toContain("Send a scheduling link instead");
  });

  it("hides the fallback when the surface can't send a follow-up", () => {
    const html = render(
      {
        type: "booking_action_preview",
        error: "Booking directly needs a paid Calendly plan.",
        provider: "calendly",
        fallback: "create_scheduling_link",
      },
      false
    );
    expect(html).not.toContain("Send a scheduling link instead");
  });

  it("builds a follow-up naming the event type and invitee", () => {
    expect(
      buildSchedulingLinkFallbackMessage({
        provider: "calendly",
        eventTypeName: "30 Minute Intro",
        invitee: { name: "Jane Doe", email: "jane@acme.com" },
      })
    ).toBe(
      'Booking directly didn\'t work. Create a scheduling link for "30 Minute Intro" on Calendly instead so Jane Doe (jane@acme.com) can pick a time.'
    );
  });
});

describe("BookingRescheduleLinkCard", () => {
  it("offers the Calendly reschedule page and a copy button without approval", () => {
    const html = renderToStaticMarkup(
      <BookingRescheduleLinkCard
        data={{
          type: "booking_reschedule_link",
          provider: "calendly",
          bookingId: "bk_1",
          bookingTitle: "Intro with Jane",
          currentStartTime: "2026-10-21T15:00:00.000Z",
          rescheduleUrl: "https://calendly.com/reschedulings/abc",
        }}
      />
    );
    expect(html).toContain("Intro with Jane");
    expect(html).toContain("Open reschedule page");
    expect(html).toContain("Copy link");
    expect(html).not.toContain("Needs approval");
  });

  it("shows the error instead of an unsafe link", () => {
    const html = renderToStaticMarkup(
      <BookingRescheduleLinkCard
        data={{
          type: "booking_reschedule_link",
          provider: "calendly",
          bookingId: "bk_1",
          bookingTitle: "Intro with Jane",
          currentStartTime: "2026-10-21T15:00:00.000Z",
          rescheduleUrl: "file:///etc/passwd",
        }}
      />
    );
    expect(html).not.toContain("file://");
    expect(html).toContain("didn&#x27;t return a reschedule link");
  });
});
