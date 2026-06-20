import { describe, expect, it } from "bun:test";
import type { MeetingParticipantPreview, TeamMember } from "../../shared/types";
import {
  buildMeetingHeaderParticipants,
  buildUpcomingParticipantPreviews,
  enrichMeetingListItemWithTeamAvatars,
  shouldShowUpcomingJoinAction,
} from "./upcoming-meeting";
import { createDefaultMeetingViewerAccess, type MeetingListItem } from "../../shared/types";

const TEAM_MEMBER: TeamMember = {
  id: "member-1",
  userId: "user-1",
  name: "Alice Actual",
  email: "alice@example.com",
  role: "member",
  jobTitle: null,
  image: "https://example.com/alice.png",
  joinedAt: "2026-03-25T10:00:00.000Z",
};

const MEETING_PARTICIPANT: MeetingParticipantPreview = {
  email: "alice@example.com",
  displayName: "Alice From Meeting",
  avatarUrl: null,
  avatarSource: "fallback",
};

describe("upcoming-meeting", () => {
  it("matches attendees to team members and uses member images", () => {
    const result = buildUpcomingParticipantPreviews(
      ["Alice@example.com"],
      [TEAM_MEMBER]
    );

    expect(result).toEqual([
      {
        email: "alice@example.com",
        displayName: "Alice Actual",
        avatarUrl: "https://example.com/alice.png",
        avatarSource: "google",
      },
    ]);
  });

  it("falls back to the email local-part when no team member is found", () => {
    const result = buildUpcomingParticipantPreviews(
      ["external.guest@example.com"],
      []
    );

    expect(result).toEqual([
      {
        email: "external.guest@example.com",
        displayName: "external.guest",
        avatarUrl: null,
        avatarSource: "fallback",
      },
    ]);
  });

  it("deduplicates attendees case-insensitively", () => {
    const result = buildUpcomingParticipantPreviews(
      ["ALICE@example.com", "alice@example.com", " alice@example.com "],
      [TEAM_MEMBER]
    );

    expect(result).toHaveLength(1);
    expect(result[0]?.email).toBe("alice@example.com");
  });

  it("uses upcoming participants and count when scheduled meetings have none", () => {
    const upcomingParticipants = buildUpcomingParticipantPreviews(
      ["alice@example.com", "bob@example.com"],
      [TEAM_MEMBER]
    );

    const result = buildMeetingHeaderParticipants({
      meetingParticipants: [],
      meetingParticipantCount: 0,
      upcomingParticipants,
      upcomingParticipantCount: 2,
    });

    expect(result.participantCount).toBe(2);
    expect(result.participantsPreview).toEqual(upcomingParticipants);
  });

  it("keeps meeting participants as the primary source and fills missing avatar data from upcoming context", () => {
    const result = buildMeetingHeaderParticipants({
      meetingParticipants: [MEETING_PARTICIPANT],
      meetingParticipantCount: 1,
      upcomingParticipants: buildUpcomingParticipantPreviews(
        ["alice@example.com"],
        [TEAM_MEMBER]
      ),
      upcomingParticipantCount: 1,
    });

    expect(result.participantCount).toBe(1);
    expect(result.participantsPreview).toEqual([
      {
        email: "alice@example.com",
        displayName: "Alice From Meeting",
        avatarUrl: "https://example.com/alice.png",
        avatarSource: "google",
      },
    ]);
  });

  it("shows the join action only when a meeting url exists", () => {
    expect(
      shouldShowUpcomingJoinAction({ meetingUrl: "https://meet.google.com/abc" })
    ).toBe(true);
    expect(shouldShowUpcomingJoinAction({ meetingUrl: "   " })).toBe(false);
    expect(shouldShowUpcomingJoinAction(null)).toBe(false);
  });

  it("fills missing meeting list avatars from org team members", () => {
    const meeting: MeetingListItem = {
      id: "meeting-1",
      title: "Weekly sync",
      source: "GOOGLE_MEET",
      status: "COMPLETED",
      scheduledStart: null,
      actualStart: "2026-02-25T10:00:00.000Z",
      actualEnd: "2026-02-25T10:30:00.000Z",
      createdAt: "2026-02-25T09:55:00.000Z",
      participantCount: 1,
      taskCount: 0,
      hasTranscription: true,
      mode: "STANDARD",
      viewerAccess: createDefaultMeetingViewerAccess(),
      participantsPreview: [
        {
          ...MEETING_PARTICIPANT,
          avatarUrl: null,
          avatarSource: "fallback",
        },
      ],
    };

    const enriched = enrichMeetingListItemWithTeamAvatars(meeting, [TEAM_MEMBER]);

    expect(enriched.participantsPreview).toEqual([
      {
        email: "alice@example.com",
        displayName: "Alice From Meeting",
        avatarUrl: "https://example.com/alice.png",
        avatarSource: "profile",
      },
    ]);
  });

  it("does not add unrelated team members to meeting participant previews", () => {
    const meeting: MeetingListItem = {
      id: "meeting-2",
      title: "Planning",
      source: "GOOGLE_MEET",
      status: "COMPLETED",
      scheduledStart: null,
      actualStart: "2026-02-25T10:00:00.000Z",
      actualEnd: "2026-02-25T10:30:00.000Z",
      createdAt: "2026-02-25T09:55:00.000Z",
      participantCount: 1,
      taskCount: 0,
      hasTranscription: true,
      mode: "STANDARD",
      viewerAccess: createDefaultMeetingViewerAccess(),
      participantsPreview: [MEETING_PARTICIPANT],
    };

    const unrelatedMember: TeamMember = {
      ...TEAM_MEMBER,
      id: "member-2",
      email: "bob@example.com",
      name: "Bob",
      image: "https://example.com/bob.png",
    };

    const enriched = enrichMeetingListItemWithTeamAvatars(meeting, [
      TEAM_MEMBER,
      unrelatedMember,
    ]);

    expect(enriched.participantsPreview).toHaveLength(1);
    expect(enriched.participantsPreview[0]?.email).toBe("alice@example.com");
  });
});
