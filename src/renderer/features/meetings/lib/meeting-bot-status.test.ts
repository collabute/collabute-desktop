import { describe, expect, it } from "bun:test";
import {
  getMeetingBotPresentation,
  isSupportedBotMeetingUrl,
} from "./meeting-bot-status";

describe("getMeetingBotPresentation", () => {
  it.each([
    ["REQUESTED", "Notetaker scheduled"],
    ["SCHEDULED", "Notetaker scheduled"],
    ["DISPATCHING", "Sending…"],
    ["ACTIVE", "In meeting"],
    ["PROCESSING", "Processing notes"],
    ["COMPLETED", "Notes ready"],
  ])("renders %s as a non-repeatable state", (status, label) => {
    expect(getMeetingBotPresentation(status)).toEqual({
      label,
      action: null,
      disabled: true,
      busy: ["DISPATCHING", "PROCESSING"].includes(status),
    });
  });

  it.each(["FAILED", "PARTIAL"])(
    "offers an explicit retry for %s",
    (status) => {
      expect(getMeetingBotPresentation(status)).toMatchObject({
        label: "Retry notetaker",
        action: "retry",
        disabled: false,
      });
    }
  );

  it("keeps a cancelled or unknown capture sendable", () => {
    expect(getMeetingBotPresentation("CANCELLED").action).toBe("send");
    expect(getMeetingBotPresentation(undefined).action).toBe("send");
  });

  it.each([
    ["https://meet.google.com/abc-defg-hij", true],
    ["https://us02web.zoom.us/j/123456789", true],
    ["https://teams.microsoft.com/l/meetup-join/example", false],
    [null, false],
  ])("recognizes supported notetaker URLs", (url, supported) => {
    expect(isSupportedBotMeetingUrl(url)).toBe(supported);
  });
});
