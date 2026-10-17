import {
  CODING_AGENT_SETUP,
  mapCodingAgentProviders,
} from "@shared/lib/implementation";

// Logos for the services the agent acts on. Keys cover integration ids,
// integration types, and the provider names artifacts carry.
const INTEGRATION_LOGOS: Record<string, string> = {
  google: "/google-calendar-logo.png",
  google_calendar: "/google-calendar-logo.png",
  outlook: "/Microsoft_Outlook-Logo.wine-4240596842.png",
  outlook_calendar: "/Microsoft_Outlook-Logo.wine-4240596842.png",
  microsoft: "/Microsoft_Outlook-Logo.wine-4240596842.png",
  caldav: "/caldav-logo.svg",
  caldav_calendar: "/caldav-logo.svg",
  icloud: "/icloud-logo.svg",
  icloud_calendar: "/icloud-logo.svg",
  fastmail: "/fastmail-logo.svg",
  yahoo: "/yahoo-logo.svg",
  zoho: "/zoho-logo.svg",
  nextcloud: "/nextcloud-logo.svg",
  calendly: "/calendly-logo.svg",
  calcom: "/calcom-logo.svg",
  "cal.com": "/calcom-logo.svg",
  linear: "/linear-icon.png",
  jira: "/jira-logo.png",
  gmail: "/gmail-logo.webp",
  slack: "/slack-logo.png",
  microsoft_teams: "/teams-logo.png",
  teams: "/teams-logo.png",
  vercel: "/vercel-logo.svg",
  github: "/github-invertocat-black.png",
  posthog: "/posthog-logo-stacked.png",
  notion: "/notion-logo.png",
  ...mapCodingAgentProviders((provider) => CODING_AGENT_SETUP[provider].logoSrc),
};

// Marks that are black on transparent need a tile so they read in dark mode.
// Linear gets its brand tile with the mark knocked out to white.
const LOGO_TILES: Record<string, "light" | "linear"> = {
  github: "light",
  vercel: "light",
  notion: "light",
  linear: "linear",
};

export function integrationLogoSrc(
  provider: string | null | undefined
): string | undefined {
  if (!provider) return undefined;
  return INTEGRATION_LOGOS[provider.trim().toLowerCase()];
}

export function integrationLogoTile(
  provider: string | null | undefined
): "light" | "linear" | null {
  if (!provider) return null;
  return LOGO_TILES[provider.trim().toLowerCase()] ?? null;
}
