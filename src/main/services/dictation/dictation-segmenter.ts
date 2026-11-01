/**
 * Splits a dictation's settled transcript into stable segments, so each can
 * be cleaned while the user is still talking. A segment ends at a sentence
 * end, or where the user paused; it's a range of words, so a late
 * correction from speech-to-text shows up as a new revision of the same id.
 */

/** Longest segment the clean-up endpoint takes. */
export const MAX_SEGMENT_CHARS = 600;

export interface DictationSegment {
  id: string;
  /** Bumped whenever the words under the segment change. */
  revision: number;
  text: string;
}

interface Range {
  id: string;
  revision: number;
  start: number;
  end: number;
  text: string;
}

const SENTENCE_END = /[.!?؟…]["'”’)\]]*$/u;

function wordsOf(text: string): string[] {
  return text.split(/\s+/u).filter(Boolean);
}

export class DictationSegmenter {
  private words: string[] = [];
  private ranges: Range[] = [];
  private nextId = 1;

  /** Stable segments, in order. */
  segments(): DictationSegment[] {
    return this.ranges.map(({ id, revision, text }) => ({
      id,
      revision,
      text,
    }));
  }

  /** Words after the last stable segment. */
  tail(): string {
    return this.words.slice(this.cutAt()).join(" ");
  }

  wordCount(): number {
    return this.words.length;
  }

  /**
   * Feeds the latest settled transcript. `pause`: nothing new was settled for
   * a while, so the words after the last segment become one too. Returns the
   * segments that are new or whose words changed.
   */
  update(
    settled: string,
    options: { pause?: boolean } = {}
  ): DictationSegment[] {
    this.words = wordsOf(settled);
    const changed = this.reconcile();
    changed.push(...this.cut(options.pause === true));
    return changed;
  }

  /**
   * The final transcript. Existing segments are checked against it; the rest
   * is returned as one or more tail segments, without making them stable.
   */
  finish(finalText: string): {
    segments: DictationSegment[];
    tail: DictationSegment[];
  } {
    this.words = wordsOf(finalText);
    this.reconcile();
    const tail: DictationSegment[] = [];
    let start = this.cutAt();
    let tailIndex = 0;
    while (start < this.words.length) {
      const end = this.fit(start, this.words.length);
      tail.push({
        id: `tail-${(tailIndex += 1)}`,
        revision: 0,
        text: this.words.slice(start, end).join(" "),
      });
      start = end;
    }
    return { segments: this.segments(), tail };
  }

  private cutAt(): number {
    return this.ranges[this.ranges.length - 1]?.end ?? 0;
  }

  /** Re-reads every segment's words; drops segments past the transcript's end. */
  private reconcile(): DictationSegment[] {
    const changed: DictationSegment[] = [];
    const kept: Range[] = [];
    for (const range of this.ranges) {
      if (range.start >= this.words.length) continue;
      const end = Math.min(range.end, this.words.length);
      const text = this.words.slice(range.start, end).join(" ");
      if (text !== range.text || end !== range.end) {
        range.end = end;
        range.text = text;
        range.revision += 1;
        changed.push({ id: range.id, revision: range.revision, text });
      }
      kept.push(range);
    }
    this.ranges = kept;
    return changed;
  }

  private cut(pause: boolean): DictationSegment[] {
    const added: DictationSegment[] = [];
    let start = this.cutAt();
    let chars = 0;
    for (let index = start; index < this.words.length; index += 1) {
      const word = this.words[index];
      chars += word.length + (index > start ? 1 : 0);
      if (chars > MAX_SEGMENT_CHARS && index > start) {
        added.push(this.add(start, index));
        start = index;
        chars = word.length;
      }
      if (SENTENCE_END.test(word)) {
        added.push(this.add(start, index + 1));
        start = index + 1;
        chars = 0;
      }
    }
    if (pause && start < this.words.length) {
      added.push(this.add(start, this.words.length));
    }
    return added;
  }

  /** The end of the longest run from `start` that fits a segment. */
  private fit(start: number, limit: number): number {
    let end = start + 1;
    while (
      end < limit &&
      this.charsBetween(start, end + 1) <= MAX_SEGMENT_CHARS
    ) {
      end += 1;
    }
    return end;
  }

  private charsBetween(start: number, end: number): number {
    let chars = 0;
    for (let index = start; index < end; index += 1) {
      chars += this.words[index].length + (index > start ? 1 : 0);
    }
    return chars;
  }

  private add(start: number, end: number): DictationSegment {
    const text = this.words.slice(start, end).join(" ");
    const range: Range = {
      id: `s${this.nextId++}`,
      revision: 0,
      start,
      end,
      text,
    };
    this.ranges.push(range);
    return { id: range.id, revision: 0, text };
  }
}
