/**
 * Keeps one transcription token minted ahead of time. Tokens are single-use
 * and expire after five minutes, so a spare is minted right after each use:
 * the follow-up a voice-agent reply opens, or the next dictation, starts
 * without a round trip to the gateway.
 */
export interface SpareTokenOptions<T> {
  mint: (key: string) => Promise<T>;
  /** A spare older than this is dropped rather than risk it expiring mid-use. */
  maxAgeMs: number;
  now?: () => number;
}

export interface SpareTokens<T> {
  /**
   * A fresh spare if one is ready for `key`, otherwise a new mint. With
   * `keepSpare` off no spare is minted after it, for a caller that is
   * itself getting ready ahead of time.
   */
  take(key: string, keepSpare?: boolean): Promise<T>;
  clear(): void;
}

interface Spare<T> {
  key: string;
  mintedAt: number;
  value: Promise<T>;
}

export function createSpareTokens<T>(
  options: SpareTokenOptions<T>
): SpareTokens<T> {
  const now = options.now ?? Date.now;
  let spare: Spare<T> | null = null;

  const refill = (key: string): void => {
    const value = options.mint(key);
    const entry: Spare<T> = { key, mintedAt: now(), value };
    spare = entry;
    value.catch(() => {
      if (spare === entry) spare = null;
    });
  };

  return {
    async take(key, keepSpare = true) {
      const current = spare;
      spare = null;
      const usable =
        current &&
        current.key === key &&
        now() - current.mintedAt < options.maxAgeMs;
      const value = usable
        ? await current.value.catch(() => options.mint(key))
        : await options.mint(key);
      if (keepSpare) refill(key);
      return value;
    },
    clear() {
      spare = null;
    },
  };
}
