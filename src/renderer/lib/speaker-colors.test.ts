import { formatSpeaker } from "./speaker-colors";

describe("formatSpeaker", () => {
  it("labels diarized mic speakers in meeting room mode", () => {
    expect(formatSpeaker("them-1", "microphone")).toBe("Speaker 2");
  });

  it("labels self for standard microphone capture", () => {
    expect(formatSpeaker("me", "microphone")).toBe("You");
  });
});
