import { describe, expect, it } from "bun:test";
import {
  cleanObservedName,
  cleanSpeakerObservation,
} from "./speaker-observation-names";

describe("speaker observation names", () => {
  it("normalizes names and drops the ones meeting-service rejects", () => {
    expect(cleanObservedName("  Ｓａｒａ   Ahmadi ")).toBe("Sara Ahmadi");
    expect(cleanObservedName("sara@example.com")).toBeNull();
    expect(cleanObservedName("https://zoom.us/j/1")).toBeNull();
    expect(cleanObservedName("acme.com")).toBeNull();
    expect(cleanObservedName("Sara\u0007")).toBeNull();
    expect(cleanObservedName("a".repeat(81))).toBeNull();
    expect(cleanObservedName("   ")).toBeNull();
  });

  it("keeps an event's good names and drops its bad ones", () => {
    expect(
      cleanSpeakerObservation({
        type: "ACTIVE_SPEAKERS",
        observedAt: 1,
        names: ["Sara", "sara@example.com", "Sara", "Omid"],
        confidence: 1.4,
      })
    ).toEqual({
      type: "ACTIVE_SPEAKERS",
      observedAt: 1,
      names: ["Sara", "Omid"],
      confidence: 1,
    });
    expect(
      cleanSpeakerObservation({
        type: "PARTICIPANTS",
        observedAt: 2,
        names: ["Lena", "www.example.org"],
        selfName: "me@example.com",
      })
    ).toEqual({
      type: "PARTICIPANTS",
      observedAt: 2,
      names: ["Lena"],
      selfName: null,
    });
  });

  it("caps active names at 50 and participants at 500 per event", () => {
    const names = Array.from({ length: 600 }, (_, i) => `Person ${i}`);
    const active = cleanSpeakerObservation({
      type: "ACTIVE_SPEAKERS",
      observedAt: 1,
      names,
      confidence: 1,
    });
    const participants = cleanSpeakerObservation({
      type: "PARTICIPANTS",
      observedAt: 1,
      names,
      selfName: null,
    });
    expect(active.names).toHaveLength(50);
    expect(participants.names).toHaveLength(500);
  });
});
