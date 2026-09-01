import { describe, expect, it } from "bun:test";
import { isLiveMeetingUrl } from "./meeting-end-detection";
import {
  isJoinMeetingContext,
  stripMeetingTitleDecorations,
} from "./meeting-join-detection";

const NATIVE_APPS = new Set([
  "zoom.us",
  "Microsoft Teams",
  "Webex",
  "Slack",
  "Discord",
]);

function join(
  appName: string,
  windowTitle: string,
  meetingUrl: string | null = null
): boolean {
  return isJoinMeetingContext(
    { appName, windowTitle, meetingUrl },
    {
      nativeMeetingApps: NATIVE_APPS,
      isSupportedBrowser: appName === "Helium" || appName === "Google Chrome",
    }
  );
}

describe("isLiveMeetingUrl", () => {
  it("accepts a Meet room URL and rejects home/landing", () => {
    expect(isLiveMeetingUrl("https://meet.google.com/abc-defg-hij")).toBe(true);
    expect(
      isLiveMeetingUrl("https://meet.google.com/abc-defg-hij?authuser=3")
    ).toBe(true);
    expect(isLiveMeetingUrl("https://meet.google.com/home")).toBe(false);
    expect(isLiveMeetingUrl("https://meet.google.com/home?authuser=3")).toBe(
      false
    );
    expect(isLiveMeetingUrl("https://meet.google.com/")).toBe(false);
    expect(isLiveMeetingUrl("https://meet.google.com/landing")).toBe(false);
  });

  it("does not treat Discord channels as meetings", () => {
    expect(isLiveMeetingUrl("https://discord.com/channels/1/2")).toBe(false);
  });
});

describe("stripMeetingTitleDecorations", () => {
  it("strips Helium memory/audio suffixes and unread badges so fingerprints stay stable", () => {
    expect(
      stripMeetingTitleDecorations(
        "(1) Calendar | Luna Tajik | Microsoft Teams - High memory usage - 1,002 MB"
      )
    ).toBe("Calendar | Luna Tajik | Microsoft Teams");
    expect(
      stripMeetingTitleDecorations(
        "Chat | Vocherry | Microsoft Teams - Audio playing - High memory usage - 930 MB"
      )
    ).toBe("Chat | Vocherry | Microsoft Teams");
  });
});

describe("isJoinMeetingContext — production false positives", () => {
  it("does not treat Helium Teams calendar as a meeting", () => {
    expect(
      join(
        "Helium",
        "Calendar | Luna Tajik | Microsoft Teams - High memory usage - 824 MB"
      )
    ).toBe(false);
    expect(join("Helium", "Calendar | Microsoft Teams")).toBe(false);
    expect(join("Helium", "Calendar")).toBe(false);
  });

  it("does not treat Helium Teams chat/activity as a meeting", () => {
    expect(join("Helium", "(1) Chat | Monsters")).toBe(false);
    expect(join("Helium", "Chat | Andisheh Dadashzadeh")).toBe(false);
    expect(
      join(
        "Helium",
        "Chat | Andisheh Dadashzadeh | Microsoft Teams - High memory usage - 958 MB"
      )
    ).toBe(false);
    expect(
      join("Helium", "(2) Activity | Microsoft Teams - High memory usage - 836 MB")
    ).toBe(false);
    expect(
      join("Helium", "Chat | Meeting join | Vocherry | Microsoft Teams")
    ).toBe(false);
    expect(join("Helium", "Microsoft Teams")).toBe(false);
    expect(join("Helium", "Sign In | Microsoft Teams")).toBe(false);
    expect(join("Helium", "Download Teams Desktop and Mobile Apps")).toBe(false);
  });

  it("does not treat Meet home or unrelated pages as meetings", () => {
    expect(join("Helium", "Google Meet", "https://meet.google.com/home")).toBe(
      false
    );
    expect(join("Helium", "New Tab", "https://meet.google.com/home")).toBe(
      false
    );
    expect(
      join(
        "Helium",
        "feat: Auto-end meetings when Zoom/browser/Slack call finishes · collabute/collabute-desktop@051a6b5"
      )
    ).toBe(false);
    expect(
      join(
        "Helium",
        'behrooz evans on X: "I was on the call with an investor and first thing that came to his mind"'
      )
    ).toBe(false);
  });

  it("does not treat idle native Zoom/Teams windows as meetings", () => {
    expect(join("zoom.us", "Zoom")).toBe(false);
    expect(join("Microsoft Teams", "Microsoft Teams")).toBe(false);
    expect(join("Microsoft Teams", "Chat | Microsoft Teams")).toBe(false);
    expect(join("Slack", "Slack")).toBe(false);
  });
});

describe("isJoinMeetingContext — real meetings", () => {
  it("detects a live Google Meet room URL", () => {
    expect(
      join(
        "Helium",
        "Meet – nht-rwsf-tmv - Camera and microphone recording",
        "https://meet.google.com/nht-rwsf-tmv"
      )
    ).toBe(true);
  });

  it("detects a Meet room from the title when Helium drops the URL", () => {
    expect(join("Helium", "Meet – jzj-gsse-qnr")).toBe(true);
    expect(
      join("Helium", "Meet - jzj-gsse-qnr - Camera and microphone recording")
    ).toBe(true);
  });

  it("detects Zoom join URLs and in-call titles", () => {
    expect(
      join("Google Chrome", "Standup", "https://zoom.us/j/123456789")
    ).toBe(true);
    expect(join("zoom.us", "Weekly standup | Zoom Meeting Controls")).toBe(true);
  });
});
