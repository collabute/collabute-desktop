import { describe, expect, it } from "bun:test";
import { formatRecordingDuration } from "./recording-format";

describe("formatRecordingDuration", () => {
  it("formats seconds into m:ss", () => {
    expect(formatRecordingDuration(0)).toBe("0:00");
    expect(formatRecordingDuration(5)).toBe("0:05");
    expect(formatRecordingDuration(65)).toBe("1:05");
    expect(formatRecordingDuration(600)).toBe("10:00");
  });
});
