export type DictationRouteAction = "paste" | "memory";

const ROUTE_TIMEOUT_MS = 6_000;

/** Jev was saving ordinary dictation as memory. Paste until that decision is reliable. */
const MEMORY_ROUTING_ENABLED = false;

/** `cleaned` goes along only when it says something the transcript doesn't. */
export function routeBody(
  transcript: string,
  cleaned: string | undefined
): { transcript: string; cleaned?: string } {
  const text = cleaned?.trim();
  return text && text !== transcript
    ? { transcript, cleaned: text }
    : { transcript };
}

export async function routeFinishedDictation(input: {
  apiUrl: string;
  accessToken: string;
  transcript: string;
  /** The cleaned text that would be pasted, when clean-up changed it. */
  cleaned?: string;
}): Promise<DictationRouteAction> {
  if (!MEMORY_ROUTING_ENABLED) return "paste";

  const transcript = input.transcript.trim();
  if (!transcript || !input.accessToken.trim()) return "paste";

  try {
    const response = await fetch(
      `${input.apiUrl.replace(/\/$/, "")}/api/ai/dictation-route`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${input.accessToken}`,
        },
        body: JSON.stringify(routeBody(transcript, input.cleaned)),
        signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS),
      }
    );
    if (!response.ok) return "paste";
    const body = (await response.json()) as { action?: unknown };
    return body.action === "memory" ? "memory" : "paste";
  } catch {
    return "paste";
  }
}
