import {
  parseDictationShortcutUpdate,
  type DictationShortcut,
} from "./dictation-shortcut";

/**
 * Transforms: the user selects text in any app, presses a shortcut, and the
 * gateway rewrites it in place (/api/ai/dictation-transform). Polish and
 * Prompt engineer are built in; custom ones carry the user's instruction.
 */
export type BuiltInTransformId = "polish" | "prompt";

export interface DictationTransform {
  id: string;
  /** Shown in the app only; never sent to the model. */
  name: string;
  instruction: string;
}

export interface DictationTransformSettings {
  custom: DictationTransform[];
  /** Rewrite selection; a key combination only. */
  shortcut: DictationShortcut;
  /** What the shortcut runs: a built-in id or a custom transform's id. */
  shortcutTransformId: string;
  /** Run on every Flow dictation before it's pasted; null is off. */
  afterDictationId: string | null;
}

/** What the gateway's `transform` field takes. */
export type DictationTransformPayload =
  | BuiltInTransformId
  | { instruction: string; name?: string };

export const BUILT_IN_TRANSFORM_IDS: readonly BuiltInTransformId[] = [
  "polish",
  "prompt",
];
export const DICTATION_TRANSFORMS_LIMIT = 20;
export const DICTATION_TRANSFORM_NAME_CHARS = 100;
export const DICTATION_TRANSFORM_INSTRUCTION_CHARS = 500;
/** The gateway's limit on selected text, in code points. */
export const DICTATION_TRANSFORM_TEXT_CHARS = 8_000;

/** ⌥⇧R: free in Collabute and Safari; dictation and Obvee default to modifier taps. */
export const DEFAULT_TRANSFORM_SHORTCUT: DictationShortcut = {
  kind: "combo",
  accelerator: "Alt+Shift+R",
};

export const DEFAULT_TRANSFORM_SETTINGS: DictationTransformSettings = {
  custom: [],
  shortcut: DEFAULT_TRANSFORM_SHORTCUT,
  shortcutTransformId: "polish",
  afterDictationId: null,
};

export function isBuiltInTransform(id: unknown): id is BuiltInTransformId {
  return id === "polish" || id === "prompt";
}

/** Length in code points, as the gateway counts it. */
export function codePointLength(text: string): number {
  return Array.from(text).length;
}

export function clipCodePoints(text: string, max: number): string {
  return codePointLength(text) <= max ? text : Array.from(text).slice(0, max).join("");
}

function cleanName(value: string): string {
  return clipCodePoints(value.replace(/\s+/gu, " ").trim(), DICTATION_TRANSFORM_NAME_CHARS).trim();
}

export function parseDictationTransforms(value: unknown): DictationTransform[] {
  if (!Array.isArray(value)) return [];
  const transforms: DictationTransform[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as { id?: unknown; name?: unknown; instruction?: unknown };
    if (
      typeof record.id !== "string" ||
      !record.id ||
      isBuiltInTransform(record.id) ||
      seen.has(record.id) ||
      typeof record.name !== "string" ||
      typeof record.instruction !== "string"
    ) {
      continue;
    }
    const name = cleanName(record.name);
    const instruction = clipCodePoints(
      record.instruction.trim(),
      DICTATION_TRANSFORM_INSTRUCTION_CHARS
    ).trim();
    if (!name || !instruction) continue;
    seen.add(record.id);
    transforms.push({ id: record.id, name, instruction });
    if (transforms.length === DICTATION_TRANSFORMS_LIMIT) break;
  }
  return transforms;
}

function knownId(id: unknown, custom: readonly DictationTransform[]): id is string {
  return (
    typeof id === "string" &&
    (isBuiltInTransform(id) || custom.some((transform) => transform.id === id))
  );
}

/** Stored or sent settings; anything unknown falls back to the defaults. */
export function parseDictationTransformSettings(
  value: unknown
): DictationTransformSettings {
  if (!value || typeof value !== "object") return DEFAULT_TRANSFORM_SETTINGS;
  const record = value as {
    custom?: unknown;
    shortcut?: unknown;
    shortcutTransformId?: unknown;
    afterDictationId?: unknown;
  };
  const custom = parseDictationTransforms(record.custom);
  const shortcut = parseDictationShortcutUpdate(record.shortcut);
  return {
    custom,
    shortcut: shortcut?.kind === "combo" ? shortcut : DEFAULT_TRANSFORM_SHORTCUT,
    shortcutTransformId: knownId(record.shortcutTransformId, custom)
      ? record.shortcutTransformId
      : "polish",
    afterDictationId: knownId(record.afterDictationId, custom)
      ? record.afterDictationId
      : null,
  };
}

/** The gateway's `transform` for an id, or null when it no longer exists. */
export function transformPayload(
  id: string,
  custom: readonly DictationTransform[]
): DictationTransformPayload | null {
  if (isBuiltInTransform(id)) return id;
  const transform = custom.find((item) => item.id === id);
  return transform ? { instruction: transform.instruction, name: transform.name } : null;
}

/** "polish", "prompt" or "custom", for analytics; never the instruction. */
export function transformKind(id: string): BuiltInTransformId | "custom" {
  return isBuiltInTransform(id) ? id : "custom";
}

/** A transform run: counts and timing only, never text. */
export interface DictationTransformMetrics {
  trigger: "shortcut" | "dictation";
  transform: BuiltInTransformId | "custom";
  outcome: "pasted" | "copied" | "kept" | "empty" | "cancelled" | "failed";
  /** Why it failed, when it did. */
  reason?: string;
  inputChars: number;
  outputChars: number;
  latencyMs: number;
}

const OUTCOMES = new Set(["pasted", "copied", "kept", "empty", "cancelled", "failed"]);

export function parseDictationTransformMetrics(
  value: unknown
): DictationTransformMetrics | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const count = (key: string) => {
    const number = record[key];
    return typeof number === "number" && Number.isFinite(number) && number >= 0
      ? Math.round(number)
      : null;
  };
  const inputChars = count("inputChars");
  const outputChars = count("outputChars");
  const latencyMs = count("latencyMs");
  if (
    (record.trigger !== "shortcut" && record.trigger !== "dictation") ||
    (record.transform !== "custom" && !isBuiltInTransform(record.transform)) ||
    typeof record.outcome !== "string" ||
    !OUTCOMES.has(record.outcome) ||
    inputChars === null ||
    outputChars === null ||
    latencyMs === null
  ) {
    return null;
  }
  return {
    trigger: record.trigger,
    transform: record.transform,
    outcome: record.outcome as DictationTransformMetrics["outcome"],
    ...(typeof record.reason === "string" && /^[a-z_]{1,32}$/.test(record.reason)
      ? { reason: record.reason }
      : {}),
    inputChars,
    outputChars,
    latencyMs,
  };
}
