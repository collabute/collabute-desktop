const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export interface PollIntegrationStatusOptions<TStatus> {
  /**
   * Fetches the latest status for a single poll attempt. Return `null` when
   * the response wasn't OK; throwing is also treated as "not yet connected"
   * and the poll simply continues on the next attempt.
   */
  fetchStatus: (signal: AbortSignal) => Promise<TStatus | null>;
  /** Returns true once `status` indicates the integration is connected. */
  isConnected: (status: TStatus) => boolean;
  /** Delay between poll attempts. Defaults to 1000ms. */
  pollIntervalMs?: number;
  /** Abort timeout applied to each individual `fetchStatus` call. Defaults to 5000ms. */
  perAttemptTimeoutMs?: number;
  /**
   * Total number of poll attempts to make (attempt-count based timeout).
   * Mutually exclusive with `maxDurationMs`; defaults to 120 attempts
   * (~2 minutes at the default 1s interval) when neither is set.
   */
  maxAttempts?: number;
  /**
   * Total wall-clock duration to keep polling for (deadline based timeout),
   * instead of a fixed attempt count. Takes precedence over `maxAttempts`.
   */
  maxDurationMs?: number;
  /** Optional hook invoked after each unsuccessful attempt, for progress logging. */
  onProgress?: (attempt: number) => void;
  /** Overridable for tests; defaults to a real setTimeout-based delay. */
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Shared "open a browser OAuth flow, then poll our own status endpoint until
 * it flips to connected" loop used by every desktop-initiated integration
 * connect flow (Notion, Slack, Teams, Vercel, PostHog). Each caller keeps its
 * own success/timeout/error handling on top — this only owns the
 * wait-and-retry control flow, so the near-identical hand-rolled loops that
 * used to live in each IPC handler can't drift from one another.
 *
 * Two timeout styles are supported because the original handlers used both:
 * an attempt-count budget (Notion/Slack/Teams: exactly `maxAttempts` tries
 * regardless of how long each one takes) and a wall-clock deadline
 * (Vercel/PostHog: keep trying until `maxDurationMs` has elapsed). Pass
 * whichever one the original call site used to preserve its exact timeout
 * behavior.
 *
 * Resolves to the first status for which `isConnected` is true, or `null`
 * once the attempt/duration budget is exhausted.
 */
export async function pollIntegrationStatus<TStatus>(
  options: PollIntegrationStatusOptions<TStatus>
): Promise<TStatus | null> {
  const {
    fetchStatus,
    isConnected,
    pollIntervalMs = 1000,
    perAttemptTimeoutMs = 5000,
    maxAttempts,
    maxDurationMs,
    onProgress,
    sleep = defaultSleep,
  } = options;

  const deadline =
    maxDurationMs !== undefined ? Date.now() + maxDurationMs : undefined;
  const resolvedMaxAttempts = maxAttempts ?? 120;

  let attempt = 0;
  const withinBudget = () =>
    deadline !== undefined ? Date.now() < deadline : attempt < resolvedMaxAttempts;

  while (withinBudget()) {
    attempt++;
    await sleep(pollIntervalMs);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), perAttemptTimeoutMs);
      const status = await fetchStatus(controller.signal).finally(() =>
        clearTimeout(timeoutId)
      );
      if (status && isConnected(status)) {
        return status;
      }
    } catch {
      // Network hiccup or abort — keep polling.
    }

    onProgress?.(attempt);
  }

  return null;
}

/**
 * Builds a `fetchStatus` function for the common case: GET a JSON status
 * endpoint with a bearer token, treating a non-OK response as "not connected
 * yet" rather than an error.
 */
export function createJsonStatusFetcher<TStatus>(
  url: string,
  accessToken: string
): (signal: AbortSignal) => Promise<TStatus | null> {
  return async (signal) => {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal,
    });
    if (!response.ok) return null;
    return (await response.json()) as TStatus;
  };
}
