import { formatSpeaker, speakerColorToDotClass } from "./speaker-colors";

describe("formatSpeaker", () => {
  it("labels diarized mic speakers in meeting room mode", () => {
    expect(formatSpeaker("them-1", "microphone")).toBe("Speaker 2");
  });

  it("labels self for standard microphone capture", () => {
    expect(formatSpeaker("me", "microphone")).toBe("You");
  });
});

describe("speakerColorToDotClass", () => {
  it("maps palette text classes to explicit dot classes", () => {
    expect(speakerColorToDotClass("text-[var(--speaker-1)]")).toBe(
      "bg-[var(--speaker-1)]"
    );
    expect(speakerColorToDotClass("text-[var(--speaker-self)]")).toBe(
      "bg-[var(--speaker-self)]"
    );
  });

  it("never returns black or white dot classes", () => {
    const palette = [
      "text-[var(--speaker-1)]",
      "text-[var(--speaker-2)]",
      "text-[var(--speaker-3)]",
      "text-[var(--speaker-4)]",
      "text-[var(--speaker-5)]",
      "text-[var(--speaker-6)]",
      "text-[var(--speaker-7)]",
      "text-[var(--speaker-8)]",
      "text-[var(--speaker-self)]",
    ] as const;

    for (const textClass of palette) {
      const dotClass = speakerColorToDotClass(textClass);
      expect(dotClass).not.toMatch(/black|white|foreground|background|primary|muted|neutral|slate|zinc|stone|gray/i);
    }
  });
});
