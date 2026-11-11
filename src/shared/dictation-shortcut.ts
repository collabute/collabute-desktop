export type DictationModifier = "command" | "control" | "option" | "shift";

/**
 * Which keyboard the key names are for. macOS shows ⌘ ⌥ ⌃ ⇧; Windows shows
 * Ctrl, Alt, Shift and Win, and never a Mac glyph.
 */
export type ShortcutKeyPlatform = "mac" | "windows";

/** The key names for a Node platform string: Windows on win32, the Mac otherwise. */
export function shortcutKeyPlatform(platform: string): ShortcutKeyPlatform {
  return platform === "win32" ? "windows" : "mac";
}

export type DictationShortcut =
  | { kind: "modifier"; modifier: DictationModifier }
  | { kind: "combo"; accelerator: string };

/** Double-tap ⌃ to dictate; a ⌘ double-tap is the voice agent. */
export const DEFAULT_DICTATION_SHORTCUT: DictationShortcut = {
  kind: "modifier",
  modifier: "control",
};

/** Double-tap ⌘ to talk to Obvee, the voice agent. */
export const DEFAULT_AGENT_SHORTCUT: DictationShortcut = {
  kind: "modifier",
  modifier: "command",
};

const MODIFIER_ORDER = ["Command", "Control", "Alt", "Shift"] as const;

const MODIFIER_ALIASES = new Map<string, (typeof MODIFIER_ORDER)[number]>([
  ["command", "Command"],
  ["cmd", "Command"],
  ["meta", "Command"],
  ["control", "Control"],
  ["ctrl", "Control"],
  ["alt", "Alt"],
  ["option", "Alt"],
  ["shift", "Shift"],
]);

const RESERVED_ACCELERATORS = new Set([
  "Command+A",
  "Command+C",
  "Command+F",
  "Command+H",
  "Command+M",
  "Command+N",
  "Command+Q",
  "Command+S",
  "Command+Space",
  "Command+T",
  "Command+Tab",
  "Command+V",
  "Command+W",
  "Command+X",
  "Command+Z",
  "Command+Shift+Z",
  "Control+A",
  "Control+C",
  "Control+V",
  "Control+X",
  "Control+Z",
]);

/**
 * Windows and almost every Windows app use these. A global dictation shortcut
 * takes its keys from every app while Collabute runs, so they can't be one.
 * (Tab, Escape and Delete combos are already refused as BLOCKED_KEYS.)
 */
const WINDOWS_RESERVED_ACCELERATORS = new Set([
  "Control+A",
  "Control+C",
  "Control+F",
  "Control+N",
  "Control+O",
  "Control+P",
  "Control+R",
  "Control+S",
  "Control+T",
  "Control+V",
  "Control+W",
  "Control+X",
  "Control+Y",
  "Control+Z",
  "Control+F4",
  "Control+Shift+N",
  "Control+Shift+S",
  "Control+Shift+T",
  "Control+Shift+Z",
  "Alt+F4",
  "Alt+Space",
  "Shift+F10",
]);

export const RESERVED_SHORTCUT_ERROR =
  "That shortcut belongs to the system. Try another combination.";

/** Whether a combo belongs to the system on this keyboard. */
function isReservedAccelerator(
  accelerator: string,
  platform: ShortcutKeyPlatform
): boolean {
  // Windows keeps the Mac's list too: its Command is the Windows key there
  // (Win+V, Win+Tab), and its Control entries are the same keys.
  if (RESERVED_ACCELERATORS.has(accelerator)) return true;
  return (
    platform === "windows" && WINDOWS_RESERVED_ACCELERATORS.has(accelerator)
  );
}

const BLOCKED_KEYS = new Set(["Escape", "Enter", "Tab", "Backspace", "Delete"]);

export interface ShortcutCapture {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

/**
 * A shortcut sent from Settings, or null when it isn't a valid one. Unlike
 * the normalizers it never swaps a bad value for a default.
 */
export function parseDictationShortcutUpdate(
  value: unknown
): DictationShortcut | null {
  return readShortcut(value);
}

export function normalizeDictationShortcut(value: unknown): DictationShortcut {
  return readShortcut(value) ?? DEFAULT_DICTATION_SHORTCUT;
}

export function normalizeAgentShortcut(value: unknown): DictationShortcut {
  return readShortcut(value) ?? DEFAULT_AGENT_SHORTCUT;
}

function readShortcut(value: unknown): DictationShortcut | null {
  if (!value || typeof value !== "object") return null;
  const record = value as {
    kind?: unknown;
    modifier?: unknown;
    accelerator?: unknown;
  };

  if (record.kind === "modifier" && isDictationModifier(record.modifier)) {
    return { kind: "modifier", modifier: record.modifier };
  }

  if (record.kind === "combo" && typeof record.accelerator === "string") {
    const accelerator = canonicalAccelerator(record.accelerator);
    if (accelerator && !RESERVED_ACCELERATORS.has(accelerator)) {
      return { kind: "combo", accelerator };
    }
  }

  return null;
}

export function shortcutFromCapture(
  input: ShortcutCapture,
  platform: ShortcutKeyPlatform = "mac"
): { shortcut: DictationShortcut } | { error: string } {
  if (isModifierKey(input.key)) {
    if (platform === "windows" && input.key === "Meta") {
      return { error: WINDOWS_KEY_ERROR };
    }
    return {
      shortcut: {
        kind: "modifier",
        modifier: modifierFromKey(input.key),
      },
    };
  }

  const key = canonicalKey(input.key === " " ? "Space" : input.key);
  if (!key || BLOCKED_KEYS.has(key)) {
    return { error: "That key can't be a shortcut." };
  }

  const modifiers: string[] = [];
  if (input.metaKey) modifiers.push("Command");
  if (input.ctrlKey) modifiers.push("Control");
  if (input.altKey) modifiers.push("Alt");
  if (input.shiftKey) modifiers.push("Shift");

  if (modifiers.length === 0 && !isFunctionKey(key)) {
    return {
      error:
        platform === "windows"
          ? "Hold Ctrl, Alt or Shift with that key. A bare letter would type instead of dictating."
          : "Hold Command, Control, Option, or Shift with that key. A bare letter would just type.",
    };
  }

  const accelerator = [...modifiers, key].join("+");
  if (isReservedAccelerator(accelerator, platform)) {
    return { error: RESERVED_SHORTCUT_ERROR };
  }

  return { shortcut: { kind: "combo", accelerator } };
}

/** The Windows key opens Start, so it can't be a double-tap shortcut there. */
export const WINDOWS_KEY_ERROR =
  "The Windows key opens Start. Use Ctrl, Alt or Shift instead.";

/** Whether a shortcut can be used on this platform; an error to show if not. */
export function dictationShortcutError(
  shortcut: DictationShortcut,
  platform: ShortcutKeyPlatform
): string | null {
  if (
    platform === "windows" &&
    shortcut.kind === "modifier" &&
    shortcut.modifier === "command"
  ) {
    return WINDOWS_KEY_ERROR;
  }
  // The Mac's list is checked when a shortcut is captured, as before.
  if (
    platform === "windows" &&
    shortcut.kind === "combo" &&
    isReservedAccelerator(shortcut.accelerator, platform)
  ) {
    return RESERVED_SHORTCUT_ERROR;
  }
  return null;
}

export function dictationShortcutParts(
  shortcut: DictationShortcut,
  platform: ShortcutKeyPlatform = "mac"
): string[] {
  if (shortcut.kind === "modifier") {
    return [modifierName(shortcut.modifier, platform)];
  }

  return shortcut.accelerator.split("+").map((part) => {
    if (part === "Command") return modifierName("command", platform);
    if (part === "Control") return modifierName("control", platform);
    if (part === "Alt") return modifierName("option", platform);
    if (part === "Shift") return modifierName("shift", platform);
    return part;
  });
}

/**
 * The shortcut as one label for a sentence: "⌃" or "⌘ K" on the Mac,
 * "Ctrl" or "Ctrl+K" on Windows.
 */
export function dictationShortcutLabel(
  shortcut: DictationShortcut,
  platform: ShortcutKeyPlatform = "mac"
): string {
  return dictationShortcutParts(shortcut, platform).join(
    platform === "windows" ? "+" : " "
  );
}

export function dictationFinishHint(shortcut: DictationShortcut): string {
  const label = dictationShortcutParts(shortcut).join(" ");
  return shortcut.kind === "modifier"
    ? `Tap ${label} once to finish`
    : `Press ${label} to finish`;
}

/**
 * Stored dictation shortcut on load. It never replaces the user's choice:
 * a stored ⌘ double-tap stays (Settings explains that Talk to Flow is off
 * while dictation uses ⌘). It used to move ⌘ to the default once, for the
 * voice agent, but preferences saved without the "done" marker (fresh
 * installs, and the pre-Oct 31 load-before-ready bug) ran that move again
 * after the next restart, usually an update, and users lost their shortcut.
 * Hold fn is gone: a stored fn shortcut normalizes to the default.
 * `changed` means the marker should be saved.
 */
export function migrateDictationShortcutForAgent(
  stored: unknown,
  alreadyMigrated: boolean
): { shortcut: DictationShortcut; changed: boolean } {
  return { shortcut: normalizeDictationShortcut(stored), changed: !alreadyMigrated };
}

export function dictationShortcutsMatch(
  left: DictationShortcut,
  right: DictationShortcut
): boolean {
  if (left.kind !== right.kind) return false;
  if (left.kind === "modifier" && right.kind === "modifier") {
    return left.modifier === right.modifier;
  }
  if (left.kind === "combo" && right.kind === "combo") {
    return left.accelerator === right.accelerator;
  }
  return false;
}

export function isModifierKey(key: string): boolean {
  return (
    key === "Meta" || key === "Control" || key === "Alt" || key === "Shift"
  );
}

export function modifierFromKey(key: string): DictationModifier {
  if (key === "Control") return "control";
  if (key === "Alt") return "option";
  if (key === "Shift") return "shift";
  return "command";
}

function isDictationModifier(value: unknown): value is DictationModifier {
  return (
    value === "command" ||
    value === "control" ||
    value === "option" ||
    value === "shift"
  );
}

function modifierName(
  modifier: DictationModifier,
  platform: ShortcutKeyPlatform
): string {
  if (platform === "windows") {
    if (modifier === "control") return "Ctrl";
    if (modifier === "option") return "Alt";
    if (modifier === "shift") return "Shift";
    return "Win";
  }
  if (modifier === "control") return "⌃";
  if (modifier === "option") return "⌥";
  if (modifier === "shift") return "⇧";
  return "⌘";
}

function canonicalAccelerator(raw: string): string | null {
  const modifiers: string[] = [];
  let key: string | null = null;

  for (const part of raw.split("+")) {
    const token = part.trim();
    if (!token) return null;
    const modifier = MODIFIER_ALIASES.get(token.toLowerCase());
    if (modifier) {
      if (!modifiers.includes(modifier)) modifiers.push(modifier);
      continue;
    }
    if (key) return null;
    key = canonicalKey(token);
    if (!key || BLOCKED_KEYS.has(key)) return null;
  }

  if (!key) return null;
  if (modifiers.length === 0 && !isFunctionKey(key)) return null;
  modifiers.sort(
    (left, right) =>
      MODIFIER_ORDER.indexOf(left as (typeof MODIFIER_ORDER)[number]) -
      MODIFIER_ORDER.indexOf(right as (typeof MODIFIER_ORDER)[number])
  );
  return [...modifiers, key].join("+");
}

function canonicalKey(part: string): string | null {
  if (isFunctionKey(part.toUpperCase())) return part.toUpperCase();
  if (/^[a-z]$/i.test(part)) return part.toUpperCase();
  if (/^[0-9]$/.test(part)) return part;

  const named: Record<string, string> = {
    " ": "Space",
    space: "Space",
    arrowup: "Up",
    up: "Up",
    arrowdown: "Down",
    down: "Down",
    arrowleft: "Left",
    left: "Left",
    arrowright: "Right",
    right: "Right",
    escape: "Escape",
    enter: "Enter",
    return: "Return",
    tab: "Tab",
    backspace: "Backspace",
    delete: "Delete",
  };
  if (part === "ArrowUp") return "Up";
  if (part === "ArrowDown") return "Down";
  if (part === "ArrowLeft") return "Left";
  if (part === "ArrowRight") return "Right";
  return named[part.toLowerCase()] ?? null;
}

function isFunctionKey(key: string): boolean {
  return /^F([1-9]|1[0-2])$/.test(key);
}
