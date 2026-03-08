import { describe, expect, it } from "bun:test";
import {
  applySpeechFinal,
  applySpeechInterim,
  buildSpeechDraftValue,
  createSpeechDraftState,
} from "./speech-dictation-state";

describe("speech dictation state", () => {
  it("replaces the current selection and appends interim text at the cursor anchor", () => {
    const draft = createSpeechDraftState("hello world", 6, 11);
    const updated = applySpeechInterim(draft, "meeting recap");

    expect(buildSpeechDraftValue(updated)).toBe("hello meeting recap");
  });

  it("merges final transcript segments with spacing and clears interim text", () => {
    const draft = createSpeechDraftState("status", 6, 6);
    const withInterim = applySpeechInterim(draft, " update");
    const finalized = applySpeechFinal(withInterim, "update");
    const withSecondFinal = applySpeechFinal(finalized, "for tomorrow");

    expect(buildSpeechDraftValue(withSecondFinal)).toBe(
      "status update for tomorrow"
    );
    expect(withSecondFinal.interimText).toBe("");
    expect(withSecondFinal.animationKey).toBe(2);
  });

  it("preserves spacing against surrounding draft text", () => {
    const draft = createSpeechDraftState("Send", 4, 4);
    const finalized = applySpeechFinal(draft, "a follow up");
    const withSuffix = {
      ...finalized,
      baseAfter: "email",
    };

    expect(buildSpeechDraftValue(withSuffix)).toBe("Send a follow up email");
  });

  it("retains the original draft when no speech has been captured yet", () => {
    const draft = createSpeechDraftState("hello world", 6, 11);

    expect(draft.originalValue).toBe("hello world");
    expect(draft.baseBefore).toBe("hello ");
    expect(draft.baseAfter).toBe("");
  });
});
