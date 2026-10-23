import { describe, expect, it } from "bun:test";
import {
  isRecoverableStreamError,
  joinTranscript,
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
});
