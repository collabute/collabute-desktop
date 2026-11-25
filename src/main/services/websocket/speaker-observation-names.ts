import type { SpeakerObservationEvent } from "../../../shared/types";

const MAX_NAME_LENGTH = 80;
const MAX_ACTIVE_NAMES = 50;
const MAX_PARTICIPANT_NAMES = 500;
const CONTROL_CHARACTER = /\p{Cc}/u;
const URL_LIKE = /(:\/\/|www\.|\.(com|net|org|io|ai|co|app|dev|me|us)\b)/i;

/**
 * A name meeting-service will accept, or null. It rejects a whole
 * speaker:observations batch over one email, URL, control character or
 * over-long name, so bad names are dropped here instead.
 */
export function cleanObservedName(raw: string): string | null {
  if (CONTROL_CHARACTER.test(raw)) return null;
  const name = raw.normalize("NFKC").replace(/\s+/g, " ").trim();
  if (!name || name.length > MAX_NAME_LENGTH) return null;
  if (name.includes("@") || URL_LIKE.test(name)) return null;
  return name;
}

function cleanNames(names: string[], limit: number): string[] {
  const cleaned: string[] = [];
  for (const raw of names) {
    const name = cleanObservedName(raw);
    if (name && !cleaned.includes(name)) cleaned.push(name);
    if (cleaned.length === limit) break;
  }
  return cleaned;
}

/** The event with only names meeting-service accepts, within its per-event limits. */
export function cleanSpeakerObservation(
  event: SpeakerObservationEvent
): SpeakerObservationEvent {
  if (event.type === "ACTIVE_SPEAKERS") {
    return {
      ...event,
      names: cleanNames(event.names, MAX_ACTIVE_NAMES),
      confidence: Math.min(1, Math.max(0, event.confidence)),
    };
  }
  return {
    ...event,
    names: cleanNames(event.names, MAX_PARTICIPANT_NAMES),
    selfName: event.selfName ? cleanObservedName(event.selfName) : null,
  };
}
