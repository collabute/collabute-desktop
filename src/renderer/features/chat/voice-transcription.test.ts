import { describe, expect, it } from "bun:test";
import {
  isNoTranscriptError,
  isRecoverableStreamError,
  joinTranscript,
  transcriptionLanguageOptions,
} from "./voice-transcription";

describe("voice transcription reconnects", () => {
  it("joins what each stream heard", () => {
    expect(joinTranscript("", "hello there")).toBe("hello there");
    expect(joinTranscript("check my calendar", " for tomorrow ")).toBe(
      "check my calendar for tomorrow"
    );
    expect(joinTranscript("done", "")).toBe("done");
  });

  it("reconnects when the provider drops the stream", () => {
    expect(
      isRecoverableStreamError(new Error("Transcription provider stream error"))
    ).toBe(true);
    expect(
      isRecoverableStreamError(
        new Error("Connection error on AI Gateway transcription stream")
      )
    ).toBe(true);
  });

  it("gives up when another stream would fail the same way", () => {
    expect(isRecoverableStreamError(new Error("UNAUTHORIZED"))).toBe(false);
    expect(
      isRecoverableStreamError(new Error("VOICE_TOKEN_RATE_LIMITED 429"))
    ).toBe(false);
    expect(
      isRecoverableStreamError(new DOMException("Aborted", "AbortError"))
    ).toBe(false);
  });

  it("knows an empty stream from a failure", () => {
    expect(isNoTranscriptError(new Error("No transcript generated."))).toBe(
      true
    );
    const named = new Error("x");
    named.name = "AI_NoTranscriptGeneratedError";
    expect(isNoTranscriptError(named)).toBe(true);
    expect(
      isNoTranscriptError(new Error("Transcription provider stream error"))
    ).toBe(false);
  });
});

describe("transcriptionLanguageOptions", () => {
  it("sends no language when it should be detected", () => {
    expect(transcriptionLanguageOptions(undefined)).toBeUndefined();
  });

  it("locks the speech model only to a picked language", () => {
    expect(transcriptionLanguageOptions("fa")).toEqual({ azure: { language: "fa" } });
  });
});
