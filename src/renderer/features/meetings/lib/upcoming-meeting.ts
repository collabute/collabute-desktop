import type {
  MeetingListItem,
  MeetingParticipantPreview,
  TeamMember,
  UpcomingMeetingContext,
} from "@shared/types";
import { getSafeAvatarUrl } from "@renderer/lib/avatar-url";

export type { UpcomingMeetingContext };

interface BuildMeetingHeaderParticipantsOptions {
  meetingParticipants?: MeetingParticipantPreview[] | null;
  meetingParticipantCount?: number | null;
  upcomingParticipants?: MeetingParticipantPreview[] | null;
  upcomingParticipantCount?: number | null;
}

export function buildUpcomingParticipantPreviews(
  attendees: string[],
  members: TeamMember[]
): MeetingParticipantPreview[] {
  const membersByEmail = new Map(
    members
      .map((member) => {
        const normalizedEmail = normalizeEmail(member.email);
        return normalizedEmail ? [normalizedEmail, member] : null;
      })
      .filter((entry): entry is [string, TeamMember] => entry !== null)
  );

  const seen = new Set<string>();

  return attendees.flatMap((attendee) => {
    const normalizedEmail = normalizeEmail(attendee);
    if (!normalizedEmail || seen.has(normalizedEmail)) {
      return [];
    }

    seen.add(normalizedEmail);

    const member = membersByEmail.get(normalizedEmail);
    const avatarUrl = getSafeAvatarUrl(member?.image);

    return [
      {
        email: normalizedEmail,
        displayName:
          member?.name?.trim() || deriveDisplayNameFromEmail(normalizedEmail),
        avatarUrl,
        avatarSource: avatarUrl ? "google" : "fallback",
      },
    ];
  });
}

export function buildMeetingHeaderParticipants({
  meetingParticipants,
  meetingParticipantCount,
  upcomingParticipants,
  upcomingParticipantCount,
}: BuildMeetingHeaderParticipantsOptions): {
  participantCount: number;
  participantsPreview: MeetingParticipantPreview[];
} {
  const primaryParticipants = meetingParticipants ?? [];
  const fallbackParticipants = upcomingParticipants ?? [];

  const participantsPreview = mergeParticipantPreviews(
    primaryParticipants,
    fallbackParticipants
  );
  const resolvedMeetingCount = Math.max(
    meetingParticipantCount ?? 0,
    primaryParticipants.length
  );
  const resolvedUpcomingCount = Math.max(
    upcomingParticipantCount ?? 0,
    fallbackParticipants.length
  );

  return {
    participantCount:
      resolvedMeetingCount > 0 ? resolvedMeetingCount : resolvedUpcomingCount,
    participantsPreview,
  };
}

export function shouldShowUpcomingJoinAction(
  context: Pick<UpcomingMeetingContext, "meetingUrl"> | null | undefined
): boolean {
  return Boolean(context?.meetingUrl?.trim());
}

export function enrichMeetingListItemWithTeamAvatars(
  meeting: MeetingListItem,
  teamMembers: TeamMember[]
): MeetingListItem {
  const participants = meeting.participantsPreview ?? [];
  if (participants.length === 0 || teamMembers.length === 0) {
    return meeting;
  }

  const membersByEmail = new Map(
    teamMembers
      .map((member) => {
        const normalizedEmail = normalizeEmail(member.email);
        return normalizedEmail ? [normalizedEmail, member] as const : null;
      })
      .filter((entry): entry is readonly [string, TeamMember] => entry !== null)
  );

  const enrichedParticipants = participants.map((participant) => {
    if (participant.avatarUrl) {
      return participant;
    }

    const normalizedEmail = normalizeEmail(participant.email);
    if (!normalizedEmail) {
      return participant;
    }

    const member = membersByEmail.get(normalizedEmail);
    if (!member) {
      return participant;
    }

    const avatarUrl = getSafeAvatarUrl(member.image);
    if (!avatarUrl) {
      return participant;
    }

    return {
      ...participant,
      avatarUrl,
      avatarSource: "profile" as const,
    };
  });

  return {
    ...meeting,
    participantsPreview: enrichedParticipants,
  };
}

function mergeParticipantPreviews(
  primaryParticipants: MeetingParticipantPreview[],
  fallbackParticipants: MeetingParticipantPreview[]
): MeetingParticipantPreview[] {
  const merged = new Map<string, MeetingParticipantPreview>();

  const upsert = (
    candidate: MeetingParticipantPreview,
    preferCandidate: boolean
  ) => {
    const key = getParticipantKey(candidate);
    if (!key) return;

    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, candidate);
      return;
    }

    merged.set(key, {
      email: preferCandidate
        ? candidate.email ?? existing.email
        : existing.email ?? candidate.email,
      displayName: preferCandidate
        ? candidate.displayName ?? existing.displayName
        : existing.displayName ?? candidate.displayName,
      avatarUrl: preferCandidate
        ? candidate.avatarUrl ?? existing.avatarUrl
        : existing.avatarUrl ?? candidate.avatarUrl,
      avatarSource:
        (preferCandidate
          ? candidate.avatarUrl ?? existing.avatarUrl
          : existing.avatarUrl ?? candidate.avatarUrl)
          ? "google"
          : "fallback",
    });
  };

  for (const participant of primaryParticipants) {
    upsert(participant, true);
  }

  for (const participant of fallbackParticipants) {
    upsert(participant, false);
  }

  return Array.from(merged.values());
}

function getParticipantKey(
  participant: MeetingParticipantPreview
): string | null {
  const normalizedEmail = normalizeEmail(participant.email);
  if (normalizedEmail) return normalizedEmail;

  const normalizedName = participant.displayName?.trim().toLowerCase();
  if (normalizedName) return `name:${normalizedName}`;

  return null;
}

function normalizeEmail(email: string | null | undefined): string | null {
  const normalizedEmail = email?.trim().toLowerCase();
  return normalizedEmail ? normalizedEmail : null;
}

function deriveDisplayNameFromEmail(email: string): string {
  return email.split("@")[0]?.trim() || email;
}
