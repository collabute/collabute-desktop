import type { DictationStyle } from "./local-clean";
import { MAX_SEGMENT_CHARS } from "./dictation-segmenter";

/** The gateway takes this many segments per request. */
export const MAX_CLEAN_SEGMENTS = 8;
/** Context the gateway sees from earlier in the dictation. */
const MAX_PREVIOUS_CHARS = 600;

export interface DictationCleanContext {
  app?: string;
  bundleId?: string;
  style?: DictationStyle;
  previous?: string;
  /** Dictionary words, so the model spells names the user's way. */
  vocabulary?: string[];
}

export interface DictationCleanRequest {
  segments: { id: string; text: string }[];
  context?: DictationCleanContext;
  language?: string;
  signal?: AbortSignal;
}

/**
 * - ok: cleaned text by segment id (only ids that were sent).
 * - unavailable: the endpoint isn't deployed (404); stop asking for a while.
 * - rate_limited: 429; stop asking for this dictation.
 * - failed: anything else (network, timeout, abort, bad body).
 */
export type DictationCleanResult =
  | { status: "ok"; segments: Map<string, string> }
  | { status: "unavailable" | "rate_limited" | "failed" };

export type DictationCleanFetch = (
  url: string,
  init: RequestInit
) => Promise<Response>;

/** A cleaned segment this different from what was said is ignored. */
function plausible(input: string, output: string): boolean {
  if (!output.trim()) return false;
  return output.length <= input.length * 2 + 40;
}

export async function cleanDictationSegments(
  input: {
    apiUrl: string;
    accessToken: string;
    fetch?: DictationCleanFetch;
  },
  request: DictationCleanRequest
): Promise<DictationCleanResult> {
  const segments = request.segments
    .filter(
      (segment) =>
        segment.text.trim() && segment.text.length <= MAX_SEGMENT_CHARS
    )
    .slice(0, MAX_CLEAN_SEGMENTS);
  if (segments.length === 0 || !input.accessToken.trim()) {
    return { status: "failed" };
  }
  const context = request.context
    ? {
        ...request.context,
        previous:
          request.context.previous?.slice(-MAX_PREVIOUS_CHARS) || undefined,
      }
    : undefined;

  const run = input.fetch ?? ((url, init) => fetch(url, init));
  try {
    const response = await run(
      `${input.apiUrl.replace(/\/$/, "")}/api/ai/dictation-clean`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${input.accessToken}`,
        },
        body: JSON.stringify({
          segments,
          ...(context ? { context } : {}),
          ...(request.language ? { language: request.language } : {}),
        }),
        signal: request.signal,
      }
    );
    if (response.status === 404) return { status: "unavailable" };
    if (response.status === 429) return { status: "rate_limited" };
    if (!response.ok) return { status: "failed" };
    const body = (await response.json().catch(() => null)) as {
      segments?: unknown;
    } | null;
    if (!body || !Array.isArray(body.segments)) return { status: "failed" };
    const sent = new Map(segments.map((segment) => [segment.id, segment.text]));
    const cleaned = new Map<string, string>();
    for (const item of body.segments) {
      if (!item || typeof item !== "object") continue;
      const { id, text } = item as { id?: unknown; text?: unknown };
      if (typeof id !== "string" || typeof text !== "string") continue;
      const original = sent.get(id);
      if (original === undefined || !plausible(original, text)) continue;
      cleaned.set(id, text.trim());
    }
    return { status: "ok", segments: cleaned };
  } catch {
    return { status: "failed" };
  }
}
