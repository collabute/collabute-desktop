import { describe, expect, it } from "bun:test";
import { normalizeVoiceLanguage, resolveVoiceLanguage } from "./index";

describe("voice language", () => {
  it("detects the language by default, so users can switch languages", () => {
    expect(normalizeVoiceLanguage(undefined)).toBe("auto");
    expect(resolveVoiceLanguage(normalizeVoiceLanguage(undefined))).toBeUndefined();
  });

  it("reads the old 'Same as the app' setting as auto-detect", () => {
    expect(normalizeVoiceLanguage("app")).toBe("auto");
    expect(resolveVoiceLanguage(normalizeVoiceLanguage("app"))).toBeUndefined();
  });

  it("locks to a language only when the user picked one", () => {
    expect(normalizeVoiceLanguage("fa")).toBe("fa");
    expect(resolveVoiceLanguage("fa")).toBe("fa");
    expect(normalizeVoiceLanguage("xx")).toBe("auto");
  });
});
