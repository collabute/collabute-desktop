/** Finished Flow audio the gateway will accept, about eight minutes of 16 kHz WAV. */
const MAX_WAV_BYTES = 16_000_000;

export type FlowTranscribeFetch = (
  url: string,
  init: RequestInit
) => Promise<Response>;

export type FlowTranscribeResult =
  | { status: "ok"; text: string }
  | { status: "failed" };

/**
 * Sends one finished Flow take to MAI-Transcribe 2.5. The words come back
 * when the user has stopped talking.
 */
export async function transcribeFlowAudio(
  input: {
    apiUrl: string;
    accessToken: string;
    fetch?: FlowTranscribeFetch;
  },
  request: { wav: Uint8Array; language?: string }
): Promise<FlowTranscribeResult> {
  if (
    !input.accessToken.trim() ||
    request.wav.length < 44 ||
    request.wav.length > MAX_WAV_BYTES
  ) {
    return { status: "failed" };
  }
  const run = input.fetch ?? ((url, init) => fetch(url, init));
  try {
    const response = await run(
      `${input.apiUrl.replace(/\/$/, "")}/api/ai/flow-transcribe`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${input.accessToken}`,
        },
        body: JSON.stringify({
          audio: Buffer.from(request.wav).toString("base64"),
          ...(request.language ? { language: request.language } : {}),
        }),
      }
    );
    if (!response.ok) return { status: "failed" };
    const body = (await response.json().catch(() => null)) as {
      text?: unknown;
    } | null;
    if (!body || typeof body.text !== "string") return { status: "failed" };
    return { status: "ok", text: body.text.trim() };
  } catch {
    return { status: "failed" };
  }
}
