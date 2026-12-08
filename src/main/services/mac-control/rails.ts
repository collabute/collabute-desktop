/**
 * Mac control's safety rails, enforced here rather than in prompts: what
 * needs the user's OK before Flow does it, and how screenshot pixels map to
 * the screen. Pure, so every rule is a unit test.
 */

/** A press that sends, posts, pays or deletes needs the user's OK first. */
export const COMMIT_LABEL =
  /\b(send|submit|post|publish|share|pay|buy|purchase|order|checkout|check out|delete|remove|erase|trash|transfer|withdraw|sell|book|reserve|confirm|sign|accept|approve|reply|forward|invite|unsubscribe|tweet)\b/i;

/** The first label that would commit something, or null. */
export function commitLabel(labels: readonly unknown[]): string | null {
  for (const label of labels) {
    if (typeof label !== "string") continue;
    const text = label.trim();
    if (text && COMMIT_LABEL.test(text)) return text.slice(0, 120);
  }
  return null;
}

/** Apps where Return sends a message to people. */
const MESSAGING_APPS = [
  "mail",
  "messages",
  "slack",
  "whatsapp",
  "telegram",
  "discord",
  "microsoft teams",
  "teams",
  "microsoft outlook",
  "outlook",
  "signal",
];
const MESSAGING_BUNDLES = [
  "com.apple.mail",
  "com.apple.mobilesms",
  "com.apple.ichat",
  "com.tinyspeck.slackmacgap",
  "net.whatsapp.whatsapp",
  "whatsapp",
  "ru.keepcoder.telegram",
  "org.telegram",
  "com.hnc.discord",
  "com.microsoft.teams",
  "com.microsoft.teams2",
  "com.microsoft.outlook",
  "org.whispersystems.signal-desktop",
];
const BROWSER_APPS = [
  "safari",
  "google chrome",
  "chrome",
  "arc",
  "firefox",
  "microsoft edge",
  "brave browser",
  "opera",
  "vivaldi",
  "chromium",
  "orion",
  "dia",
  "comet",
  "zen",
];
export type FrontWindow = {
  app: string;
  bundleId?: string;
  windowTitle?: string;
};

const normalize = (value: string | undefined) =>
  (value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\.app$/, "");

/**
 * The front window is somewhere Return sends a message to people: a mail or
 * chat app, or a browser on Gmail, Outlook, Slack, WhatsApp, Messenger,
 * LinkedIn or X. AI apps, terminals and editors aren't: a prompt sent there
 * goes to a model, which the user wants right away.
 */
export function isPeopleMessaging(front: FrontWindow): boolean {
  const app = normalize(front.app);
  const bundle = normalize(front.bundleId);
  if (MESSAGING_APPS.includes(app)) return true;
  if (bundle && MESSAGING_BUNDLES.some((id) => bundle.startsWith(id)))
    return true;
  if (BROWSER_APPS.includes(app)) {
    const title = front.windowTitle ?? "";
    // Sites where Return sends to people. "X" is case-sensitive and a word
    // of its own: the site's name, not a letter in one.
    return (
      /\b(gmail|outlook|slack|whatsapp|messenger|linkedin)\b/i.test(title) ||
      /(?:^|[\s(|·/-])X(?:$|[\s)|·/-])/.test(title)
    );
  }
  return false;
}

/** AppleScript that can run shell commands, send, delete or power off. */
const RISKY_SCRIPT =
  /\b(do shell script|delete|send|empty trash|empty the trash|shut down|restart|log out|keystroke|key code)\b/i;

/** The risky phrase in a script, or null when it can run without asking. */
export function riskyAppleScript(script: string): string | null {
  const match = RISKY_SCRIPT.exec(script);
  return match ? match[1].toLowerCase() : null;
}

/** Where the last screenshot was taken, to map its pixels to the screen. */
export type ScreenshotFrame = {
  /** Screen points of the image's top-left corner. */
  originX: number;
  originY: number;
  /** Image pixels per screen point. */
  scale: number;
  width: number;
  height: number;
};

/**
 * A point in the last screenshot's pixels, as screen points for a click.
 * Null when it falls outside the image.
 */
export function screenPoint(
  frame: ScreenshotFrame,
  x: number,
  y: number
): { x: number; y: number } | null {
  if (!Number.isFinite(x) || !Number.isFinite(y) || frame.scale <= 0)
    return null;
  if (x < 0 || y < 0 || x > frame.width || y > frame.height) return null;
  return {
    x: Math.round((frame.originX + x / frame.scale) * 100) / 100,
    y: Math.round((frame.originY + y / frame.scale) * 100) / 100,
  };
}
