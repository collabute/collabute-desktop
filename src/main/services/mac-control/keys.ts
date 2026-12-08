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

/**
 * Strokes that can send or commit somewhere other than a free app: Return
 * or Enter with any modifiers, Space (presses a focused button, so Tab then
 * Space too), and any ⌘⇧ or ⌘⌥ combo. The reason, or null.
 */
export function riskyStroke(strokes: readonly KeyStroke[]): string | null {
  for (const stroke of strokes) {
    if (stroke.keyCode === NAMED.return) return "Return";
    if (stroke.keyCode === SPACE) return "Space";
    const cmd = (stroke.flags & KEY_FLAGS.cmd) !== 0;
    if (cmd && (stroke.flags & (KEY_FLAGS.shift | KEY_FLAGS.alt)) !== 0)
      return "a ⌘⇧ or ⌘⌥ shortcut";
  }
  return null;
}

/**
 * Return or Enter, alone or with ⌘ / ⌃: what sends a message in chat and
 * mail apps. Shift+Return is a new line, so it isn't one.
 */
export function isSubmitStroke(stroke: KeyStroke): boolean {
  if (stroke.keyCode !== NAMED.return) return false;
  return (stroke.flags & (KEY_FLAGS.shift | KEY_FLAGS.alt)) === 0;
}
