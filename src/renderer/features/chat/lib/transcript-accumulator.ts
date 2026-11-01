/**
 * Builds the live transcript from streaming transcription parts.
 *
 * The AI SDK parts mean different things, per segment (`id`):
 * - `transcript-delta`: words the model has locked in; append-only.
 * - `transcript-partial`: the still-changing words after the locked-in ones.
 * - `transcript-final`: the whole segment, settled.
 *
 * Treating a partial as the whole text, then appending the next delta to it,
 * repeated words on screen ("…for tomorrow? Then create a Can you check").
 */
export type TranscriptPart =
  | { type: "transcript-delta"; id?: string; delta: string }
  | { type: "transcript-partial"; id?: string; text: string }
  | { type: "transcript-final"; id?: string; text: string };

interface Segment {
  committed: string;
  pending: string;
  final: string | null;
}

export interface TranscriptAccumulator {
  /** Applies one part and returns the full transcript so far. */
  push(part: TranscriptPart): string;
  text(): string;
  /**
   * Only the words the model has locked in (deltas and finals), without the
   * still-changing partial tail. Dictation cleans these while the user talks.
   */
  settledText(): string;
}

const NO_ID = "";

export function createTranscriptAccumulator(): TranscriptAccumulator {
  const segments = new Map<string, Segment>();

  const segment = (id: string | undefined): Segment => {
    const key = id ?? NO_ID;
    let current = segments.get(key);
    if (!current) {
      current = { committed: "", pending: "", final: null };
      segments.set(key, current);
    }
    return current;
  };

  const text = (): string => {
    const parts: string[] = [];
    for (const { committed, pending, final } of segments.values()) {
      const value = (final ?? committed + pending).trim();
      if (value) parts.push(value);
    }
    return parts.join(" ").replace(/\s+/g, " ");
  };

  const settledText = (): string => {
    const parts: string[] = [];
    for (const { committed, final } of segments.values()) {
      const value = (final ?? committed).trim();
      if (value) parts.push(value);
    }
    return parts.join(" ").replace(/\s+/g, " ");
  };

  return {
    push(part) {
      const current = segment(part.id);
      if (part.type === "transcript-delta") {
        current.committed += part.delta;
        // The locked-in words came out of the pending tail. Keep the rest of
        // it so the caption doesn't blink until the next partial arrives.
        current.pending = dropPrefix(current.pending, part.delta);
      } else if (part.type === "transcript-partial") {
        current.pending = part.text;
      } else {
        current.final = part.text;
        current.pending = "";
      }
      return text();
    },
    text,
    settledText,
  };
}

function dropPrefix(pending: string, delta: string): string {
  const head = delta.trim();
  const rest = pending.trimStart();
  if (!head || !rest.startsWith(head)) return "";
  return rest.slice(head.length);
}
