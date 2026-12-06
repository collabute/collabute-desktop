import type { MeetingDetail } from "@shared/types";

/** A meeting attendee the recap can be emailed to. */
export interface RecapAttendee {
  participantEmail: string;
  participantName: string;
  avatarUrl?: string | null;
}

function normalizeEmail(email: string | null | undefined): string | null {
  const normalized = email?.trim().toLowerCase() ?? "";
  return normalized.length > 0 ? normalized : null;
}

function fallbackParticipantName(email: string): string {
  return email.split("@")[0] || email;
}

export function buildRecapAttendees(
  meeting:
    | Pick<MeetingDetail, "participants" | "participantsPreview">
    | null
    | undefined
): RecapAttendee[] {
  const candidates = new Map<string, RecapAttendee>();

  const pushCandidate = (
    email: string | null | undefined,
    participantName: string | null | undefined
  ) => {
    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) {
      return;
    }

    const nextCandidate: RecapAttendee = {
      participantEmail: normalizedEmail,
      participantName:
        participantName?.trim() || fallbackParticipantName(normalizedEmail),
    };

    const existing = candidates.get(normalizedEmail);
    if (!existing) {
      candidates.set(normalizedEmail, nextCandidate);
      return;
    }

    if (
      existing.participantName === fallbackParticipantName(normalizedEmail) &&
      nextCandidate.participantName !== existing.participantName
    ) {
      candidates.set(normalizedEmail, nextCandidate);
    }
  };

  for (const participant of meeting?.participants ?? []) {
    pushCandidate(participant.email, participant.displayName);
  }

  for (const participant of meeting?.participantsPreview ?? []) {
    pushCandidate(participant.email, participant.displayName);
  }

  return Array.from(candidates.values());
}
