import type { MeetingDetail, SlackRecipientMatch } from "../../../shared/types";

export interface SlackShareParticipantCandidate {
  participantEmail: string;
  participantName: string;
}

function normalizeEmail(email: string | null | undefined): string | null {
  const normalized = email?.trim().toLowerCase() ?? "";
  return normalized.length > 0 ? normalized : null;
}

function fallbackParticipantName(email: string): string {
  return email.split("@")[0] || email;
}

export function buildSlackShareParticipantCandidates(
  meeting:
    | Pick<MeetingDetail, "participants" | "participantsPreview">
    | null
    | undefined
): SlackShareParticipantCandidate[] {
  const candidates = new Map<string, SlackShareParticipantCandidate>();

  const pushCandidate = (
    email: string | null | undefined,
    participantName: string | null | undefined
  ) => {
    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) {
      return;
    }

    const nextCandidate: SlackShareParticipantCandidate = {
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

export function buildFallbackSlackRecipients(
  candidates: SlackShareParticipantCandidate[]
): SlackRecipientMatch[] {
  return candidates.map((candidate) => ({
    participantEmail: candidate.participantEmail,
    participantName: candidate.participantName,
    slackUserId: null,
    slackUserName: null,
    slackAvatarUrl: null,
    matchConfidence: "none",
  }));
}
