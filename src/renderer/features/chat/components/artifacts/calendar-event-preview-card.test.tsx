import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { CalendarEventPreviewArtifactData } from "@renderer/features/chat/components/types";
import type { CaldavAccount } from "@shared/types";
import { CalendarEventPreviewCard } from "./calendar-event-preview-card";
import {
  calendarIntegrationType,
  resolveCaldavCalendarSource,
} from "./calendar-provider-display";

const confirm = async () => ({ success: true });

function caldavPreview(
  overrides: Partial<CalendarEventPreviewArtifactData> = {}
): CalendarEventPreviewArtifactData {
  return {
    type: "calendar_event_preview",
    action: "create",
    provider: "caldav",
    calendarName: "Home",
    pendingId: "pending-cal-1",
    requiresConfirmation: true,
    event: {
      title: "Dentist",
      startTime: "2026-10-21T15:00:00.000Z",
      endTime: "2026-10-21T16:00:00.000Z",
    },
    ...overrides,
  };
}

function render(data: CalendarEventPreviewArtifactData) {
  return renderToStaticMarkup(
    <CalendarEventPreviewCard data={data} onConfirm={confirm} />
  );
}

function account(
  preset: CaldavAccount["preset"],
  calendarNames: string[]
): CaldavAccount {
  return {
    id: `acc-${preset}`,
    preset,
    serverUrl: "https://caldav.example.com",
    username: "me",
    email: "me@example.com",
    displayName: null,
    status: "active",
    lastError: null,
    lastSyncAt: null,
    calendars: calendarNames.map((name) => ({
      id: name,
      url: `https://caldav.example.com/${name}`,
      displayName: name,
      color: null,
      readOnly: false,
      syncEnabled: true,
      isDefaultForWrites: false,
      lastSyncAt: null,
    })),
  };
}

describe("CalDAV calendar previews", () => {
  it("maps caldav to the CalDAV integration, not Outlook", () => {
    expect(calendarIntegrationType("caldav")).toBe("caldav_calendar");
    expect(calendarIntegrationType("google")).toBe("google_calendar");
    expect(calendarIntegrationType("outlook")).toBe("outlook_calendar");
    expect(calendarIntegrationType(undefined)).toBe("outlook_calendar");
  });

  it("names the calendar and its source in the header", () => {
    const html = render(caldavPreview());
    expect(html).toContain("Create event");
    expect(html).toContain("Adds to Home · CalDAV");
    expect(html).toContain("/caldav-logo.svg");
    expect(html).not.toContain("Outlook Calendar");
    // CalDAV ignores modifications, so there is no editor to open.
    expect(html).not.toContain("Edit details");
  });

  it("resolves the source from the connected account that owns the calendar", () => {
    expect(
      resolveCaldavCalendarSource(
        [account("icloud", ["Home", "Work"]), account("fastmail", ["Family"])],
        "home"
      )
    ).toEqual({ logo: "icloud", label: "iCloud" });
    expect(
      resolveCaldavCalendarSource(
        [account("icloud", ["Home"]), account("fastmail", ["Home"])],
        "Home"
      ).label
    ).toBe("CalDAV");
    expect(resolveCaldavCalendarSource(undefined, "Home").label).toBe("CalDAV");
  });

  it("renders delete as a destructive confirmation", () => {
    const html = render(
      caldavPreview({
        action: "delete",
        destructive: true,
        applyToSeries: false,
      })
    );
    expect(html).toContain("Delete event");
    expect(html).toContain("Delete this event from your calendar?");
    expect(html).toContain("bg-destructive/10");
  });

  it("uses series wording when the delete covers a repeating event", () => {
    const html = render(
      caldavPreview({
        action: "delete",
        destructive: true,
        applyToSeries: true,
      })
    );
    expect(html).toContain("Delete series");
    expect(html).toContain("every event in this repeating series");
  });

  it("lists the calendars to choose from on a which-calendar error", () => {
    const html = render({
      type: "calendar_event_preview",
      pendingId: "",
      requiresConfirmation: false,
      provider: "caldav",
      error: "Which calendar should I use?",
      calendars: ["Home", "Work"],
    });
    expect(html).toContain("Which calendar should I use?");
    expect(html).toContain("Tell the assistant which calendar to use:");
    expect(html).toContain("Home");
    expect(html).toContain("Work");
  });

  it("shows the CalDAV result with the server's message", () => {
    const html = render(
      caldavPreview({
        confirmationState: "done",
        confirmationResult: {
          type: "calendar_executed",
          action: "create",
          provider: "caldav",
          calendarName: "Home",
          message: 'Added "Dentist" in Home.',
          event: {
            calendarEventId: "evt-1",
            externalEventId: "uid-1",
            calendar: { id: "cal-home", name: "Home" },
            title: "Dentist",
            startTime: "2026-10-21T15:00:00.000Z",
            endTime: "2026-10-21T16:00:00.000Z",
            location: null,
            description: null,
            attendees: [],
          },
        },
      })
    );
    expect(html).toContain("Added &quot;Dentist&quot; in Home.");
    expect(html).not.toContain("View in Outlook Calendar");
  });

  it("asks to connect the CalDAV calendar when it is not connected", () => {
    const html = render(caldavPreview({ notConnected: true }));
    expect(html).toContain("CalDAV Calendar");
    expect(html).not.toContain("Connect Outlook Calendar");
  });
});
