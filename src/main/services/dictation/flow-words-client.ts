import { net } from "electron";

const REPORT_TIMEOUT_MS = 5_000;
/** The gateway rejects longer takes; it caps words by talk time anyway. */
const MAX_DURATION_MS = 60 * 60 * 1000;

export interface FlowTake {
  /** Words in the cleaned transcript (pasted, or saved to memory). */
  words: number;
  /** From the start of the take to the stop tap. */
  durationMs: number;
}

/**
 * Reports one Flow take's word count (never its text) to the gateway, which
 * keeps a lifetime total. Reaching 2,000 words unlocks the referral gift.
 * Best effort: dictation never waits on it or fails because of it.
 */
export async function reportFlowTake(input: {
  apiUrl: string;
  accessToken: string;
  take: FlowTake;
}): Promise<void> {
  const { apiUrl, accessToken, take } = input;
  if (!accessToken.trim() || take.words <= 0) return;
  try {
    await net.fetch(`${apiUrl.replace(/\/$/, "")}/api/flow/words`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        words: Math.round(take.words),
        durationMs: Math.min(MAX_DURATION_MS, Math.max(0, Math.round(take.durationMs))),
      }),
      signal: AbortSignal.timeout(REPORT_TIMEOUT_MS),
    });
  } catch {
    // Offline or the gateway is slow: this take just doesn't count.
  }
}
