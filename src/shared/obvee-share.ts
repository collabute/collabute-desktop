/** What to share: an answer (by its chat and the text shown) or a finished task. */
export type ObveeShareRequest =
  | { kind: "answer"; conversationId: string; text: string }
  | { kind: "task"; sourceId: string };

export type ObveeShareResult =
  | { ok: true; url: string }
  | { ok: false; error: string };

/**
 * Reads POST /api/obvee-shares. Only an https collabute.ai /s/<token> link with
 * no query or hash is accepted (plain http on localhost for development).
 */
export function parseObveeShareUrl(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const url = (value as Record<string, unknown>).url;
  if (typeof url !== "string") return null;
  try {
    const parsed = new URL(url);
    const local = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    const collabute = parsed.hostname === "collabute.ai" || parsed.hostname.endsWith(".collabute.ai");
    if (local ? parsed.protocol !== "http:" && parsed.protocol !== "https:" : parsed.protocol !== "https:" || !collabute) {
      return null;
    }
    if (parsed.search || parsed.hash || parsed.username || parsed.password) return null;
    return /^\/s\/[A-Za-z0-9_-]{21}$/.test(parsed.pathname) ? `${parsed.origin}${parsed.pathname}` : null;
  } catch {
    return null;
  }
}
