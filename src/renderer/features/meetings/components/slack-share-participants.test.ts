import { describe, expect, it } from "bun:test";
import {
  buildFallbackSlackRecipients,
  buildSlackShareParticipantCandidates,
} from "./slack-share-participants";

describe("slack share participant candidates", () => {
  it("collects emails from both participants and preview entries", () => {
    const candidates = buildSlackShareParticipantCandidates({
      participants: [
        {
          id: "participant-1",
          displayName: "Alice Actual",
          email: "alice@collabute.ai",
          matchedUserId: null,
          matchConfidence: null,
          joinedAt: null,
          leftAt: null,
        },
      ],
      participantsPreview: [
        {
          email: "bob@collabute.ai",
          displayName: "Bob Preview",
          avatarUrl: null,
          avatarSource: "fallback",
        },
      ],
    });

    expect(candidates).toEqual([
      {
        participantEmail: "alice@collabute.ai",
        participantName: "Alice Actual",
      },
      {
        participantEmail: "bob@collabute.ai",
        participantName: "Bob Preview",
      },
    ]);
  });

  it("deduplicates emails case-insensitively and prefers a non-fallback name", () => {
    const candidates = buildSlackShareParticipantCandidates({
      participants: [
        {
          id: "participant-1",
          displayName: null,
          email: "ALICE@collabute.ai",
          matchedUserId: null,
          matchConfidence: null,
          joinedAt: null,
          leftAt: null,
        },
      ],
      participantsPreview: [
        {
          email: "alice@collabute.ai",
          displayName: "Alice Preview",
          avatarUrl: null,
          avatarSource: "fallback",
        },
      ],
    });

    expect(candidates).toEqual([
      {
        participantEmail: "alice@collabute.ai",
        participantName: "Alice Preview",
      },
    ]);
  });

  it("ignores null and blank emails", () => {
    const candidates = buildSlackShareParticipantCandidates({
      participants: [
        {
          id: "participant-1",
          displayName: "Ignored Null",
          email: null,
          matchedUserId: null,
          matchConfidence: null,
          joinedAt: null,
          leftAt: null,
        },
        {
          id: "participant-2",
          displayName: "Ignored Blank",
          email: "   ",
          matchedUserId: null,
          matchConfidence: null,
          joinedAt: null,
          leftAt: null,
        },
      ],
      participantsPreview: [
        {
          email: null,
          displayName: "Ignored Preview",
          avatarUrl: null,
          avatarSource: "fallback",
        },
      ],
    });

    expect(candidates).toEqual([]);
    expect(buildFallbackSlackRecipients(candidates)).toEqual([]);
  });
});
