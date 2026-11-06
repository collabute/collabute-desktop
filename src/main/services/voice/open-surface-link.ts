/**
 * Opens a surface's link. A failure is logged, never thrown: the click came
 * from the notch, so nothing else would catch it. Only the host and the
 * error's name and code are logged: a query string can carry tokens, and an
 * error message may quote the URL in a form (normalized, percent-encoded)
 * that can't be reliably scrubbed.
 */
export function openSurfaceLink(
  url: string,
  open: (url: string) => Promise<void>,
  warn: (message: string) => void = console.warn
): Promise<void> {
  let host = "unknown host";
  try {
    host = new URL(url).hostname;
  } catch {
    // The schema only lets web addresses through; keep the placeholder.
  }
  return Promise.resolve()
    .then(() => open(url))
    .catch((error: unknown) => {
      warn(`[VoiceAgent] couldn't open a surface link to ${host}${describeError(error)}`);
    });
}

/** Short identifiers only: a name or code carrying anything else is dropped. */
const IDENTIFIER = /^[\w.-]{1,64}$/;

/** The error's name and code, never its message. */
function describeError(error: unknown): string {
  if (typeof error !== "object" || error === null) return "";
  const { name, code } = error as { name?: unknown; code?: unknown };
  const parts = [name, code]
    .filter((part) => typeof part === "string" || typeof part === "number")
    .map(String)
    .filter((part) => IDENTIFIER.test(part));
  return parts.length > 0 ? ` (${parts.join(", ")})` : "";
}
