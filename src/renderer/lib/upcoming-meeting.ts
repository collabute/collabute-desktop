import type {
  MeetingParticipantPreview,
  TeamMember,
} from "../../shared/types";
import { getSafeAvatarUrl } from "./avatar-url";

export interface UpcomingMeetingContext {
  meetingId: string;
  meetingUrl: string | null;
  startTime: string;
  endTime: string;
  participantCount: number;
  participantsPreview: MeetingParticipantPreview[];
}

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
