import type { YearInReviewChapterId } from "@shared/year-in-review";
import { t } from "@renderer/lib/i18n";
import actions from "@renderer/assets/year-in-review/actions.webp";
import finale from "@renderer/assets/year-in-review/finale.webp";
import flow from "@renderer/assets/year-in-review/flow.webp";
import hours from "@renderer/assets/year-in-review/hours.webp";
import listen from "@renderer/assets/year-in-review/listen.webp";
import longest from "@renderer/assets/year-in-review/longest.webp";
import newfaces from "@renderer/assets/year-in-review/newfaces.webp";
import opening from "@renderer/assets/year-in-review/opening.webp";
import peak from "@renderer/assets/year-in-review/peak.webp";
import people from "@renderer/assets/year-in-review/people.webp";
import streak from "@renderer/assets/year-in-review/streak.webp";
import logo from "@renderer/assets/year-in-review/logo.webp";
// The app's /linear-icon.png is a dark mark; this one reads on dark glass.
import linear from "@renderer/assets/year-in-review/linear.svg";

export const COLLABUTE_LOGO = logo;

/** Each chapter's landscape; Flow apps has none (black with a lilac glow). */
export const CHAPTER_BACKGROUNDS: Record<YearInReviewChapterId, string | null> =
  {
    opening,
    hours,
    peak,
    longest,
    people,
    newfaces,
    listen,
    actions,
    flow,
    streak,
    apps: null,
    finale,
  };

/** Loads every background when the story opens, so crossfades never wait on the disk. */
export function preloadBackgrounds(): void {
  for (const src of Object.values(CHAPTER_BACKGROUNDS)) {
    if (!src) continue;
    const image = new Image();
    image.src = src;
  }
}

interface AppIcon {
  src: string;
  /** Black marks get a light tile so they read on dark glass. */
  tile?: boolean;
}

/** Logos the app already ships in public/, by action source or Flow app name (lower case). */
const ICONS: Record<string, AppIcon> = {
  google_meet: { src: "/google-meet-logo.svg" },
  meet: { src: "/google-meet-logo.svg" },
  "google meet": { src: "/google-meet-logo.svg" },
  zoom: { src: "/zoom-meeting-logo.svg" },
  "zoom.us": { src: "/zoom-meeting-logo.svg" },
  teams: { src: "/teams-logo.png" },
  "microsoft teams": { src: "/teams-logo.png" },
  linear: { src: linear },
  slack: { src: "/slack-logo.png" },
  gmail: { src: "/gmail-logo.webp" },
  calendar: { src: "/google-calendar-logo.png" },
  "google calendar": { src: "/google-calendar-logo.png" },
  notion: { src: "/notion-logo.png", tile: true },
  cursor: { src: "/mcp-agents/cursor.png" },
  claude: { src: "/mcp-agents/claude.svg" },
  codex: { src: "/mcp-agents/codex.png" },
  collabute: { src: logo },
};

/** An action item's source app; unknown sources get the Collabute logo. */
export function sourceIcon(source: string): AppIcon {
  return ICONS[source.trim().toLowerCase()] ?? { src: logo };
}

/** A Flow app's icon, or null for a letter tile. */
export function appIcon(app: string): AppIcon | null {
  return ICONS[app.trim().toLowerCase()] ?? null;
}

const SOURCE_NAMES: Record<string, string> = {
  google_meet: "Google Meet",
  zoom: "Zoom",
  teams: "Microsoft Teams",
  linear: "Linear",
  jira: "Jira",
  slack: "Slack",
  gmail: "Gmail",
  collabute: "Collabute",
};

export function sourceName(source: string): string {
  const key = source.trim().toLowerCase();
  if (key === "calendar") return t("Calendar");
  return (
    SOURCE_NAMES[key] ??
    source
      .replace(/_/g, " ")
      .replace(/^\p{Ll}/u, (letter) => letter.toUpperCase())
  );
}

/** Flow's categories as a phrase: "work messages". */
export function categoryPhrase(category: string): string | null {
  switch (category) {
    case "work_message":
      return t("work messages");
    case "personal_message":
      return t("personal messages");
    case "email":
      return t("email");
    case "ai_prompt":
      return t("AI prompts");
    case "document":
      return t("documents");
    case "code":
      return t("code");
    default:
      return null;
  }
}
