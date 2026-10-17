import { describe, expect, it } from "bun:test";
import * as meetingDetailModule from "./meeting-detail";
import { resolveSavedSpeakerLabel } from "./meeting-transcript-view";

describe("meeting-detail transcript labeling", () => {
  it("prefers an attributed speaker display name over generic diarization", () => {
    expect(
      resolveSavedSpeakerLabel({
        speakerId: null,
        speakerLabel: "them-0",
        speakerDisplayName: "Alice Chen",
        participantLabelsById: new Map(),
        selfName: "Behrooz",
        externalCounterpartLabel: "Generic Counterpart",
      })
    ).toBe("Alice Chen");
  });

  it("falls back to the single known external counterpart display name", () => {
    expect(
      resolveSavedSpeakerLabel({
        speakerId: null,
        speakerLabel: "them-0",
        participantLabelsById: new Map(),
        selfName: "Behrooz",
        externalCounterpartLabel: "Ava Johnson",
      })
    ).toBe("Ava Johnson");
  });

  it("shows unnamed diarized speakers as numbered speakers, not raw labels", () => {
    expect(
      resolveSavedSpeakerLabel({
        speakerId: null,
        speakerLabel: "them-0",
        participantLabelsById: new Map(),
        selfName: "Behrooz",
        externalCounterpartLabel: null,
      })
    ).toBe("Speaker 1");
    expect(
      resolveSavedSpeakerLabel({
        speakerId: null,
        speakerLabel: "them-2",
        participantLabelsById: new Map(),
        selfName: "Behrooz",
      })
    ).toBe("Speaker 3");
  });

  it("prefers participant preview display names for email-based labels", () => {
    const resolveParticipantEmailLabel = (
      meetingDetailModule as Record<string, unknown>
    ).resolveParticipantEmailLabel as
      | ((input: {
          email?: string | null;
          participantPreviewByEmail?: Map<
            string,
            { displayName?: string | null; email?: string | null }
          >;
          fallbackDisplayName?: string | null;
        }) => string | null)
      | undefined;

    expect(
      resolveParticipantEmailLabel?.({
        email: "ava@example.com",
        participantPreviewByEmail: new Map([
          [
            "ava@example.com",
            {
              displayName: "Ava Johnson",
              email: "ava@example.com",
            },
          ],
        ]),
        fallbackDisplayName: null,
      })
    ).toBe("Ava Johnson");
  });

  it("uses preview display names for a preview-only counterpart", () => {
    const resolveParticipantEmailLabel = (
      meetingDetailModule as Record<string, unknown>
    ).resolveParticipantEmailLabel as
      | ((input: {
          email?: string | null;
          participantPreviewByEmail?: Map<
            string,
            { displayName?: string | null; email?: string | null }
          >;
          fallbackDisplayName?: string | null;
        }) => string | null)
      | undefined;

    expect(
      resolveParticipantEmailLabel?.({
        email: "behrooz@example.com",
        participantPreviewByEmail: new Map([
          [
            "behrooz@example.com",
            {
              displayName: "Behrooz",
              email: "behrooz@example.com",
            },
          ],
        ]),
      })
    ).toBe("Behrooz");
  });
});
