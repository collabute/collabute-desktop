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
    expect(speakerColorToDotClass("text-sky-400")).toBe("bg-sky-400");
    expect(speakerColorToDotClass("text-amber-400")).toBe("bg-amber-400");
  });

  it("never returns black or white dot classes", () => {
    const palette = [
      "text-sky-400",
      "text-emerald-400",
      "text-violet-400",
      "text-rose-400",
      "text-cyan-400",
      "text-orange-400",
      "text-fuchsia-400",
      "text-lime-400",
      "text-indigo-400",
      "text-pink-400",
      "text-amber-400",
    ] as const;

    for (const textClass of palette) {
      const dotClass = speakerColorToDotClass(textClass);
      expect(dotClass).not.toMatch(/black|white|foreground|background|primary|muted|neutral|slate|zinc|stone|gray/i);
    }
  });
});
