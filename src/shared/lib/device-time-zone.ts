/**
 * The Mac's own IANA time zone (e.g. "Asia/Dubai"). macOS sets it from the
 * user's location when "Set time zone automatically" is on, so this is the
 * zone they are actually in, read fresh on every call (it follows travel).
 */
export function deviceTimeZone(): string | undefined {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return zone && zone.trim() ? zone : undefined;
  } catch {
    return undefined;
  }
}

/** Header the gateway forwards so every Flow/Obvee request knows local time. */
export const TIME_ZONE_HEADER = "X-Collabute-Timezone";
