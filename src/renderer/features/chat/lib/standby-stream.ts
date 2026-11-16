/**
 * Decisions for the transcription stream kept connected ahead of the next
 * dictation turn. Connecting takes about two seconds; with a stream already
 * open, a turn's first words show under a second after they are said.
 */

/**
 * A standby stream is sent a moment of silence this often. The gateway closes
 * a stream that has had no audio for five minutes; with the silence, one sat
 * for eleven minutes and transcribed at once.
 */
export const STANDBY_KEEPALIVE_MS = 2 * 60_000;
/** How often the standby stream is looked at. */
export const STANDBY_TEND_MS = 20_000;
/** A standby stream nobody has asked for in this long is closed: the user is away. */
export const STANDBY_KEEP_MS = 30 * 60_000;
/**
 * After a standby stream fails to open (signed out, rate limited, offline) or
 * dies on its own, the next one waits at least this long: each costs a token.
 */
export const STANDBY_RETRY_MS = 2 * 60_000;
/** A live stream answers audio, silence included, well inside this; one that stays silent is dead. */
export const STANDBY_ANSWER_MS = 2_500;

export interface StandbyHealth {
  openedAt: number;
  /** When audio was last sent. */
  fedAt: number;
  /** When the service last sent anything; 0 before its first frame. */
  heardAt: number;
  /** The socket closed or never opened: a turn can't use it. */
  closed: boolean;
}

/**
 * - `open`: none is held and the user is around.
 * - `drop`: the user is away.
 * - `replace`: it closed, or its last silence went unanswered.
 * - `feed`: it is due a moment of silence.
 */
export type StandbyCare = "open" | "drop" | "replace" | "feed" | "leave";

/** What the standby stream needs now. `wantedAt` is when one was last asked for. */
export function tendStandby(
  standby: StandbyHealth | null,
  wantedAt: number,
  now: number
): StandbyCare {
  const wanted = now - wantedAt < STANDBY_KEEP_MS;
  if (!standby) return wanted ? "open" : "leave";
  if (!wanted) return "drop";
  const unanswered =
    standby.fedAt > standby.openedAt &&
    standby.heardAt < standby.fedAt &&
    now - standby.fedAt > STANDBY_ANSWER_MS;
  if (standby.closed || unanswered) return "replace";
  return now - standby.fedAt < STANDBY_KEEPALIVE_MS ? "leave" : "feed";
}

/**
 * When the next standby stream may open, after `failures` in a row died on
 * their own. The wait doubles each time, so an app that can't get one
 * (signed out, no plan, a service that drops them) stops asking every two
 * minutes; one that lived longer than its wait is replaced at once.
 */
export function standbyRetryAt(openedAt: number, failures: number): number {
  return (
    openedAt +
    Math.min(STANDBY_RETRY_MS * 2 ** Math.max(0, failures - 1), STANDBY_KEEP_MS)
  );
}
