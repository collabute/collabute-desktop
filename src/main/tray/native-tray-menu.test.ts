import { describe, expect, it } from "bun:test";
import type { MenuItemConstructorOptions } from "electron";
import type { TrayMenuContext } from "./native-tray-menu";
import {
  buildNativeTrayMenuTemplate,
  formatElapsedTime,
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
});
