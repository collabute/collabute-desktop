/**
 * Key combos as Flow says them ("cmd+shift+t", "return", "down") turned into
 * a macOS virtual key code and CGEvent flags for the notch helper's `key` op.
 * Letter and symbol codes are the ANSI layout's, as macOS numbers them.
 */

export const KEY_FLAGS = {
  shift: 0x0002_0000,
  ctrl: 0x0004_0000,
  alt: 0x0008_0000,
  cmd: 0x0010_0000,
  numericPad: 0x0020_0000,
  fn: 0x0080_0000,
} as const;

const MODIFIERS: Record<string, number> = {
  cmd: KEY_FLAGS.cmd,
  command: KEY_FLAGS.cmd,
  "⌘": KEY_FLAGS.cmd,
  meta: KEY_FLAGS.cmd,
  super: KEY_FLAGS.cmd,
  shift: KEY_FLAGS.shift,
  "⇧": KEY_FLAGS.shift,
  ctrl: KEY_FLAGS.ctrl,
  control: KEY_FLAGS.ctrl,
  "⌃": KEY_FLAGS.ctrl,
  alt: KEY_FLAGS.alt,
  option: KEY_FLAGS.alt,
  opt: KEY_FLAGS.alt,
  "⌥": KEY_FLAGS.alt,
  fn: KEY_FLAGS.fn,
};

const NAMED: Record<string, number> = {
  return: 36,
  enter: 36,
  tab: 48,
  space: 49,
  delete: 51,
  backspace: 51,
  escape: 53,
  esc: 53,
  forwarddelete: 117,
  del: 117,
  home: 115,
  end: 119,
  pageup: 116,
  pagedown: 121,
  left: 123,
  right: 124,
  down: 125,
  up: 126,
  f1: 122,
  f2: 120,
  f3: 99,
  f4: 118,
  f5: 96,
  f6: 97,
  f7: 98,
  f8: 100,
  f9: 101,
  f10: 109,
  f11: 103,
  f12: 111,
};

const CHARACTERS: Record<string, number> = {
  a: 0,
  s: 1,
  d: 2,
  f: 3,
  h: 4,
  g: 5,
  z: 6,
  x: 7,
  c: 8,
  v: 9,
  b: 11,
  q: 12,
  w: 13,
  e: 14,
  r: 15,
  y: 16,
  t: 17,
  "1": 18,
  "2": 19,
  "3": 20,
  "4": 21,
  "6": 22,
  "5": 23,
  "=": 24,
  "9": 25,
  "7": 26,
  "-": 27,
  "8": 28,
  "0": 29,
  "]": 30,
  o: 31,
  u: 32,
  "[": 33,
  i: 34,
  p: 35,
  l: 37,
  j: 38,
  "'": 39,
  k: 40,
  ";": 41,
  "\\": 42,
  ",": 43,
  "/": 44,
  n: 45,
  m: 46,
  ".": 47,
  "`": 50,
};

/** Keys that type a character (letters, digits, punctuation), with or without Shift. */
const PRINTABLE = new Set(Object.values(CHARACTERS));

const ALIASES: Record<string, string> = {
  arrowup: "up",
  arrowdown: "down",
  arrowleft: "left",
  arrowright: "right",
  page_up: "pageup",
  pgup: "pageup",
  page_down: "pagedown",
  pgdn: "pagedown",
  forward_delete: "forwarddelete",
  escape: "escape",
  plus: "=",
  equals: "=",
  minus: "-",
  comma: ",",
  period: ".",
  slash: "/",
};

/** Arrows and the navigation block carry fn (and arrows the keypad flag), as a real keyboard sends them. */
const ARROWS = new Set([123, 124, 125, 126]);
const NAVIGATION = new Set([115, 116, 117, 119, 121]);

export type KeyStroke = { keyCode: number; flags: number; key: string };

/** "cmd+shift+t" → key code and flags; null for anything it can't read. */
export function parseKeys(keys: string): KeyStroke | null {
  const parts = keys
    .trim()
    .toLowerCase()
    .split(/\s*\+\s*|\s+/)
    .filter(Boolean);
  if (parts.length === 0 || parts.length > 5) return null;
  let flags = 0;
  for (const part of parts.slice(0, -1)) {
    const flag = MODIFIERS[part];
    if (flag === undefined) return null;
    flags |= flag;
  }
  const last = ALIASES[parts.at(-1)!] ?? parts.at(-1)!;
  const keyCode = NAMED[last] ?? CHARACTERS[last];
  if (keyCode === undefined) return null;
  if (ARROWS.has(keyCode)) flags |= KEY_FLAGS.fn | KEY_FLAGS.numericPad;
  else if (NAVIGATION.has(keyCode)) flags |= KEY_FLAGS.fn;
  return { keyCode, flags, key: last };
}

/**
 * One stroke ("cmd+shift+t") or a few in a row ("tab space", "tab, space"),
 * pressed one after another. "cmd + enter" and "cmd enter" stay one combo.
 */
export function parseKeySequence(keys: string): KeyStroke[] | null {
  const text = keys
    .trim()
    .toLowerCase()
    .replace(/\s*\+\s*/g, "+");
  const parts = text.split(/[\s,]+/).filter(Boolean);
  if (parts.length > 1 && parts.length <= 10) {
    const strokes = parts.map(parseKeys);
    if (strokes.every((stroke) => stroke !== null))
      return strokes as KeyStroke[];
  }
  const single = parseKeys(keys);
  return single ? [single] : null;
}

const SPACE = 49;
const KEY_O = 31;
const KEY_M = 46;
const KEY_J = 38;
const DOWN = 125;
const DELETE_KEYS = new Set([NAMED.delete, NAMED.forwarddelete]);

const has = (stroke: KeyStroke, flag: number) => (stroke.flags & flag) !== 0;

/** Return or Enter, or ⌃M / ⌃J, which terminals and many text views take as Return. */
export function isReturnStroke(stroke: KeyStroke): boolean {
  if (stroke.keyCode === NAMED.return) return true;
  return (
    has(stroke, KEY_FLAGS.ctrl) &&
    (stroke.keyCode === KEY_M || stroke.keyCode === KEY_J)
  );
}

const FUNCTION_KEYS = new Set([
  122, 120, 99, 118, 96, 97, 98, 100, 101, 109, 103, 111,
]);
const TAB = NAMED.tab;
const ESCAPE = NAMED.escape;
/** Escape: cancels, never answers. */
export const ESCAPE_KEY = ESCAPE;

/** Where strokes go, for `planStrokes`. */
export type StrokeTarget = {
  /**
   * "free": an AI app or document; "codeEditor": an editor or IDE;
   * "runsCode": a terminal or script runner; "other": anywhere else.
   */
  context: "free" | "codeEditor" | "runsCode" | "other";
  /** The focused element takes text now (before the first stroke). */
  editable: boolean;
  /** Finder is in front: ⌘O and ⌘↓ open (and run) the selection. */
  finder?: boolean;
};

/**
 * What a few strokes in a row need, decided stroke by stroke. `risky` is
 * why they need the user's OK, or null. `editable[i]` marks a stroke that's
 * only harmless while a text field has focus (Delete, Space, a plain
 * character key): the helper
 * checks focus again right before it and stops if that's no longer so.
 *
 * Focus is only known before the first stroke: after Tab, Return, Escape,
 * a function key or any ⌘/⌃/⌥ shortcut, it may be anywhere, so a Delete or
 * Space after one counts as landing on something that isn't a text field.
 */
export function planStrokes(
  strokes: readonly KeyStroke[],
  target: StrokeTarget = { context: "other", editable: true }
): { risky: string | null; editable: boolean[] } {
  const guards: boolean[] = [];
  let editable = target.editable;
  for (const stroke of strokes) {
    const cmd = has(stroke, KEY_FLAGS.cmd);
    const modified =
      cmd || has(stroke, KEY_FLAGS.ctrl) || has(stroke, KEY_FLAGS.alt);
    const fkey = FUNCTION_KEYS.has(stroke.keyCode);
    const risky = (reason: string) => ({ risky: reason, editable: guards });
    if (target.context === "runsCode")
      return risky("everything typed here can run");
    let guard = false;
    if (DELETE_KEYS.has(stroke.keyCode)) {
      if (cmd) return risky("⌘Delete deletes");
      if (!editable) return risky("Delete deletes the selected item");
      guard = true;
    }
    if (
      target.finder &&
      cmd &&
      (stroke.keyCode === KEY_O || stroke.keyCode === DOWN)
    )
      return risky("it opens the selected item");
    if (target.context === "codeEditor") {
      if (isReturnStroke(stroke))
        return risky("Return can run or accept something here");
      if (modified) return risky("a ⌘, ⌃ or ⌥ shortcut can run something here");
      if (fkey) return risky("a function key can run or debug something here");
      // Shift+Tab switches an agent's permission mode (Claude Code); only
      // Shift with a character key is typing.
      if (has(stroke, KEY_FLAGS.shift) && !PRINTABLE.has(stroke.keyCode))
        return risky("a Shift shortcut can change what an agent may do here");
    }
    if (target.context === "other") {
      if (isReturnStroke(stroke)) return risky("Return can send or confirm");
      if (stroke.keyCode === SPACE) return risky("Space can press a button");
      if (cmd && (has(stroke, KEY_FLAGS.shift) || has(stroke, KEY_FLAGS.alt)))
        return risky("a ⌘⇧ or ⌘⌥ shortcut can send or confirm");
    }
    // In free apps Return is free, so a button Space presses is too.
    if (stroke.keyCode === SPACE && target.context === "codeEditor") {
      if (!editable) return risky("Space can press a button");
      guard = true;
    }
    // Off a text field a plain key is a shortcut: "#" reports spam in
    // Gmail, a letter files or deletes in Mail.
    if (
      PRINTABLE.has(stroke.keyCode) &&
      !modified &&
      target.context !== "free"
    ) {
      if (!editable)
        return risky(
          "a key on something that isn't a text field can act as a shortcut"
        );
      guard = true;
    }
    guards.push(guard);
    if (
      stroke.keyCode === TAB ||
      stroke.keyCode === ESCAPE ||
      isReturnStroke(stroke) ||
      modified ||
      fkey
    )
      editable = false;
  }
  return { risky: null, editable: guards };
}

/** Why these strokes need the user's OK, or null. See `planStrokes`. */
export function riskyStroke(
  strokes: readonly KeyStroke[],
  target?: StrokeTarget
): string | null {
  return planStrokes(strokes, target).risky;
}

/**
 * Return or Enter (or ⌃M / ⌃J), alone or with ⌘ / ⌃: what sends a message
 * in chat and mail apps. Shift+Return is a new line, so it isn't one.
 */
export function isSubmitStroke(stroke: KeyStroke): boolean {
  if (!isReturnStroke(stroke)) return false;
  return (stroke.flags & (KEY_FLAGS.shift | KEY_FLAGS.alt)) === 0;
}
