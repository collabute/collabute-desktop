/**
 * Opens a surface's link. A failure is logged, never thrown: the click came
 * from the notch, so nothing else would catch it. Only the host is logged,
 * because a query string can carry tokens.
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
      const message = error instanceof Error ? error.message : String(error);
      warn(
        `[VoiceAgent] couldn't open a surface link to ${host}: ${message.split(url).join(host)}`
      );
    });
}
