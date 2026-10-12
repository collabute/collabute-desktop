const SEARCH_URL = "https://www.google.com/search?q=";
const WEB_SCHEME = /^https?:\/\//i;
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;
const DOMAIN = /^([a-z0-9-]+\.)+[a-z]{2,}$/i;

export function searchUrl(query: string): string {
  return `${SEARCH_URL}${encodeURIComponent(query.trim())}`;
}

/**
 * Turns what the user typed into the address bar into a URL to load.
 * Web URLs pass through, bare hosts ("example.com/apply") get https, and
 * anything else — plain words, other schemes like `javascript:` — becomes a
 * Google search. Returns null for blank input.
 */
export function resolveAddressInput(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;

  if (WEB_SCHEME.test(text)) return text;
  if (/\s/.test(text)) return searchUrl(text);

  // "example.com:8080/x" → host "example.com". A real scheme ("mailto:a@b")
  // leaves junk in the host, so it falls through to search.
  const host = (text.split(/[/?#]/, 1)[0] ?? "").replace(/:\d+$/, "");

  if (host.toLowerCase() === "localhost" || IPV4.test(host)) {
    return `http://${text}`;
  }
  if (DOMAIN.test(host)) return `https://${text}`;

  return searchUrl(text);
}

/** "apply.ycombinator.com" for a URL, or the input when it doesn't parse. */
export function hostLabel(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.host || url;
  } catch {
    return url;
  }
}

/** What the address bar shows for a tab's URL when it isn't being edited. */
export function displayAddress(url: string): string {
  if (!url || url === "about:blank") return "";
  return url;
}
