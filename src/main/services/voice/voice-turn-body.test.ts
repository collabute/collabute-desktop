import { describe, expect, it } from "bun:test";
import { setMainLanguage } from "../../i18n";
import { setMacControlProbe } from "../mac-control/availability";
import { voiceTurnBody, voiceTurnLanguage } from "./voice-turn-body";

const input = { transcript: "Email Ali", audioDurationMs: 1234.6, surfaces: true };

describe("voice turn body", () => {
  it("sends the app's language", () => {
    expect(voiceTurnBody(input, "fa")).toEqual({
      transcript: "Email Ali",
      audioDurationMs: 1235,
      surfaces: true,
      language: "fa",
    });
    expect(voiceTurnBody(input, "ar").language).toBe("ar");
    expect(voiceTurnBody(input, "en").language).toBe("en");
  });

  it("leaves out a language the server doesn't know", () => {
    const body = voiceTurnBody(input, "de");
    expect("language" in body).toBe(false);
    expect(voiceTurnLanguage("")).toBeUndefined();
    expect(voiceTurnLanguage("fa-IR")).toBeUndefined();
  });

  it("follows the main process's language by default", () => {
    try {
      setMainLanguage("ar");
      expect(voiceTurnBody(input).language).toBe("ar");
      setMainLanguage("en");
      expect(voiceTurnBody(input).language).toBe("en");
    } finally {
      setMainLanguage("en");
    }
  });

  it("tells the server a live session is asking, and nothing otherwise", () => {
    expect(voiceTurnBody({ ...input, live: true }, "en").live).toBe(true);
    expect("live" in voiceTurnBody(input, "en")).toBe(false);
  });

  it("never sends negative or fractional audio", () => {
    expect(voiceTurnBody({ ...input, audioDurationMs: -5 }, "en").audioDurationMs).toBe(0);
  });

  it("tells the server Flow can use this Mac only when Mac control is available", () => {
    expect(voiceTurnBody(input, "en", true).clientCapabilities).toEqual({ mac: { version: 1 } });
    expect("clientCapabilities" in voiceTurnBody(input, "en", false)).toBe(false);
    try {
      setMacControlProbe(() => true);
      const expected = process.platform === "darwin" ? { mac: { version: 1 } } : undefined;
      expect(voiceTurnBody(input, "en").clientCapabilities).toEqual(expected);
      setMacControlProbe(() => false);
      expect("clientCapabilities" in voiceTurnBody(input, "en")).toBe(false);
    } finally {
      setMacControlProbe(() => false);
    }
  });
});
