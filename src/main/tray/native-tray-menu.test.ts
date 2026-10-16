import { describe, expect, it } from "bun:test";
import type { MenuItemConstructorOptions } from "electron";
import type { TrayMenuContext } from "./native-tray-menu";
import {
  buildNativeTrayMenuTemplate,
  formatElapsedTime,
  formatTrayBookingLine,
} from "./native-tray-menu";

const noop = () => {};

function createContext(
  recordingState: TrayMenuContext["recordingState"]
): TrayMenuContext {
  return {
    recordingState,
    calendarEvents: [],
    updateStatus: { status: "idle" },
    appVersion: "1.2.3",
    preferences: null,
    onOpenApp: noop,
    onOpenSettings: noop,
    onStartRecording: noop,
    onPauseRecording: noop,
    onResumeRecording: noop,
    onStopRecording: noop,
    onOpenMeeting: noop,
    onCheckForUpdates: noop,
    onToggleHideToTray: noop,
    onQuit: noop,
  };
}

function itemById(
  template: MenuItemConstructorOptions[],
  id: string
): MenuItemConstructorOptions | undefined {
  return template.find((item) => item.id === id);
}

describe("native tray menu", () => {
  it("formats elapsed time with stable-width digits", () => {
    expect(formatElapsedTime(0)).toBe("00:00");
    expect(formatElapsedTime(65)).toBe("01:05");
    expect(formatElapsedTime(3_661)).toBe("01:01:01");
  });

  it("offers direct recording while idle", () => {
    const template = buildNativeTrayMenuTemplate(
      createContext({
        status: "idle",
        meetingName: null,
        elapsedSeconds: 0,
      })
    );

    expect(itemById(template, "start-recording")?.label).toBe(
      "Record Meeting"
    );
    expect(itemById(template, "stop-recording")).toBeUndefined();
  });

  it("shows a live timer plus pause and stop while recording", () => {
    const template = buildNativeTrayMenuTemplate(
      createContext({
        status: "recording",
        meetingName: "Design Sync",
        elapsedSeconds: 65,
      })
    );

    expect(itemById(template, "recording-status")?.label).toBe(
      "● Design Sync — 01:05"
    );
    expect(itemById(template, "recording-toggle")?.label).toBe(
      "Pause Recording"
    );
    expect(itemById(template, "stop-recording")?.label).toBe(
      "Stop Recording"
    );
  });

  it("replaces pause with resume while paused", () => {
    const template = buildNativeTrayMenuTemplate(
      createContext({
        status: "paused",
        meetingName: "Design Sync",
        elapsedSeconds: 65,
      })
    );

    expect(itemById(template, "recording-status")?.label).toBe(
      "Paused · Design Sync — 01:05"
    );
    expect(itemById(template, "recording-toggle")?.label).toBe(
      "Resume Recording"
    );
  });

  it("adds a booking line under booked upcoming meetings", () => {
    const context = createContext({
      status: "idle",
      meetingName: null,
      elapsedSeconds: 0,
    });
    context.calendarEvents = [
      {
        id: "evt-1",
        provider: "caldav",
        title: "Intro call",
        startTime: "2026-10-20T15:00:00.000Z",
        endTime: "2026-10-20T15:30:00.000Z",
        meetingUrl: null,
        attendees: [],
        booking: {
          provider: "calendly",
          bookingId: "bk_1",
          eventTypeName: "30 Minute Intro",
          status: "active",
          invitees: [
            { name: "Jane Doe", email: "jane@acme.com", timezone: null },
          ],
          formAnswers: [],
          rescheduleUrl: null,
          cancelUrl: null,
        },
      },
      {
        id: "evt-2",
        title: "Standup",
        startTime: "2026-10-20T16:00:00.000Z",
        endTime: "2026-10-20T16:15:00.000Z",
        meetingUrl: null,
        attendees: [],
      },
    ];

    const upcoming = itemById(
      buildNativeTrayMenuTemplate(context),
      "upcoming-meetings"
    );
    const submenu = upcoming?.submenu as MenuItemConstructorOptions[];

    expect(formatTrayBookingLine(context.calendarEvents[0])).toBe(
      "Booked via Calendly · Jane Doe"
    );
    expect(submenu[0]?.sublabel).toBe("Booked via Calendly · Jane Doe");
    expect(submenu[1]?.sublabel).toBeUndefined();
  });
});
