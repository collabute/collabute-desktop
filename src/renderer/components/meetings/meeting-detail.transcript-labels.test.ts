import { describe, expect, it } from "bun:test";
import * as meetingDetailModule from "./meeting-detail";

describe("meeting-detail transcript labeling", () => {
  it("falls back to the single known external counterpart display name", () => {
    const resolveSpeakerLabel = (meetingDetailModule as Record<string, unknown>)
      .resolveSavedSpeakerLabel as
      | ((
          input: {
            speakerId?: string | null;
            speakerLabel?: string | null;
            participantLabelsById?: Map<string, string>;
            selfName?: string;
            externalCounterpartLabel?: string | null;
          }
        ) => string)
      | undefined;

    expect(
      resolveSpeakerLabel?.({
        speakerId: null,
        speakerLabel: "them-0",
        participantLabelsById: new Map(),
        selfName: "Behrooz",
        externalCounterpartLabel: "Ava Johnson",
      })
    ).toBe("Ava Johnson");
  });

  it("prefers participant preview display names for email-based labels", () => {
    const resolveParticipantEmailLabel = (
      meetingDetailModule as Record<string, unknown>
    ).resolveParticipantEmailLabel as
      | ((
          input: {
            email?: string | null;
            participantPreviewByEmail?: Map<
              string,
              { displayName?: string | null; email?: string | null }
            >;
            fallbackDisplayName?: string | null;
          }
        ) => string | null)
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
