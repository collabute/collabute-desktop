import type { StorageService } from "../storage";
import type { DictationHistoryEntry } from "../../../shared/dictation-history";
import {
  parseDictationStats,
  seedDictationStats,
  type DictationStats,
} from "../../../shared/dictation-stats";
import {
  parseDictationDictionary,
  type DictationReplacement,
} from "../../../shared/dictation-dictionary";
import {
  parseDictationSnippets,
  type DictationSnippet,
} from "../../../shared/dictation-snippets";
import {
  parseDictationTransformSettings,
  type DictationTransformSettings,
} from "../../../shared/dictation-transforms";
import { IPC_CHANNELS } from "../../../shared/types";

const STATS_KEY = "dictation_stats";
const DICTIONARY_KEY = "dictation_dictionary";
const SNIPPETS_KEY = "dictation_snippets";
const TRANSFORMS_KEY = "dictation_transforms";

/**
 * Dictation's word counts, dictionary, snippets and transforms, kept in secure storage next to the
 * history. `send` reaches the main window, which shows them on the
 * Dictation page.
 */
export class DictationStore {
  constructor(
    private readonly storage: StorageService,
    private readonly send: (channel: string, payload: unknown) => void
  ) {}

  private read(key: string): unknown {
    const raw = this.storage.getSecure(key);
    if (!raw) return undefined;
    try {
      return JSON.parse(raw);
    } catch {
      return undefined;
    }
  }

  /** Stored counters, or ones rebuilt from `history` the first time. */
  loadStats(history: readonly DictationHistoryEntry[]): DictationStats {
    const stored = parseDictationStats(this.read(STATS_KEY));
    if (stored) return stored;
    const seeded = seedDictationStats(history);
    this.storage.setSecure(STATS_KEY, JSON.stringify(seeded));
    return seeded;
  }

  saveStats(stats: DictationStats): void {
    this.storage.setSecure(STATS_KEY, JSON.stringify(stats));
    this.send(IPC_CHANNELS.DICTATION_STATS_CHANGED, stats);
  }

  loadDictionary(): DictationReplacement[] {
    return parseDictationDictionary(this.read(DICTIONARY_KEY));
  }

  saveDictionary(entries: DictationReplacement[]): void {
    this.storage.setSecure(DICTIONARY_KEY, JSON.stringify(entries));
    this.send(IPC_CHANNELS.DICTATION_DICTIONARY_CHANGED, entries);
  }

  loadSnippets(): DictationSnippet[] {
    return parseDictationSnippets(this.read(SNIPPETS_KEY));
  }

  saveSnippets(snippets: DictationSnippet[]): void {
    this.storage.setSecure(SNIPPETS_KEY, JSON.stringify(snippets));
  }

  loadTransforms(): DictationTransformSettings {
    return parseDictationTransformSettings(this.read(TRANSFORMS_KEY));
  }

  saveTransforms(settings: DictationTransformSettings): void {
    this.storage.setSecure(TRANSFORMS_KEY, JSON.stringify(settings));
  }
}
