export type DictationRouteAction = "paste" | "memory";

const ROUTE_TIMEOUT_MS = 6_000;

export async function routeFinishedDictation(input: {
  apiUrl: string;
  accessToken: string;
  transcript: string;
}): Promise<DictationRouteAction> {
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
        body: JSON.stringify({ transcript }),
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
