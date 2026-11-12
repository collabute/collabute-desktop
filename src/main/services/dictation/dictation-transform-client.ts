import {
  clipCodePoints,
  codePointLength,
  DICTATION_TRANSFORM_TEXT_CHARS,
  type DictationTransformPayload,
} from "../../../shared/dictation-transforms";
import { tMain } from "../../i18n";

const MAX_APP_CHARS = 200;
/** The gateway puts the language into the prompt, so letters only. */
const LANGUAGE = /^[\p{L}][\p{L} _-]{0,34}$/u;

export interface DictationTransformRequest {
  text: string;
  transform: DictationTransformPayload;
  app?: string;
  language?: string;
  signal?: AbortSignal;
}

/**
 * - ok: the rewritten text.
 * - too_long / empty: never sent; the selection is over the limit or blank.
 * - rate_limited: 429, with Retry-After in seconds when the gateway gave it.
 * - signed_out: no access token.
 * - invalid (400), failed (502, network, bad body), unavailable (503, 404),
 *   timeout (504), cancelled (aborted).
 */
export type DictationTransformResult =
  | { status: "ok"; text: string }
  | { status: "rate_limited"; retryAfterSeconds?: number }
  | {
      status:
        | "too_long"
        | "empty"
        | "signed_out"
        | "invalid"
        | "failed"
        | "unavailable"
        | "timeout"
        | "cancelled";
    };

export type DictationTransformFetch = (
  url: string,
  init: RequestInit
) => Promise<Response>;

/** The JSON body for a request, or why it can't be sent. */
export function buildTransformBody(
  request: Omit<DictationTransformRequest, "signal">
): Record<string, unknown> | { error: "too_long" | "empty" } {
  if (!request.text.trim()) return { error: "empty" };
  if (codePointLength(request.text) > DICTATION_TRANSFORM_TEXT_CHARS) {
    return { error: "too_long" };
  }
  const app = request.app?.trim() ? clipCodePoints(request.app.trim(), MAX_APP_CHARS) : "";
  const language = request.language?.trim() ?? "";
  return {
    text: request.text,
    transform: request.transform,
    ...(app ? { app } : {}),
    ...(LANGUAGE.test(language) ? { language } : {}),
  };
}

function retryAfter(response: Response): number | undefined {
  const seconds = Number(response.headers.get("Retry-After"));
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : undefined;
}

export async function transformDictationText(
  input: { apiUrl: string; accessToken: string; fetch?: DictationTransformFetch },
  request: DictationTransformRequest
): Promise<DictationTransformResult> {
  const body = buildTransformBody(request);
  if ("error" in body) return { status: body.error as "too_long" | "empty" };
  if (!input.accessToken.trim()) return { status: "signed_out" };
  const run = input.fetch ?? ((url, init) => fetch(url, init));
  try {
    const response = await run(
      `${input.apiUrl.replace(/\/$/, "")}/api/ai/dictation-transform`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${input.accessToken}`,
        },
        body: JSON.stringify(body),
        signal: request.signal,
      }
    );
    if (response.status === 429) {
      const seconds = retryAfter(response);
      return seconds ? { status: "rate_limited", retryAfterSeconds: seconds } : { status: "rate_limited" };
    }
    if (response.status === 400) return { status: "invalid" };
    if (response.status === 401) return { status: "signed_out" };
    if (response.status === 404 || response.status === 503) return { status: "unavailable" };
    if (response.status === 504) return { status: "timeout" };
    if (!response.ok) return { status: "failed" };
    const result = (await response.json().catch(() => null)) as { text?: unknown } | null;
    const text = typeof result?.text === "string" ? result.text.trim() : "";
    return text ? { status: "ok", text } : { status: "failed" };
  } catch {
    return { status: request.signal?.aborted ? "cancelled" : "failed" };
  }
}

/**
 * Runs a rewrite that must answer within `ms`: past that it's aborted and
 * reads as a timeout, so a dictation never waits on it for long.
 */
export async function transformWithin(
  ms: number,
  run: (signal: AbortSignal) => Promise<DictationTransformResult>
): Promise<DictationTransformResult> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<DictationTransformResult>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve({ status: "timeout" });
    }, ms);
  });
  try {
    return await Promise.race([
      run(controller.signal).catch((): DictationTransformResult => ({ status: "failed" })),
      deadline,
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** What the notch says when a rewrite didn't go through. */
export function transformFailureMessage(
  result: Exclude<DictationTransformResult, { status: "ok" }>
): string {
  switch (result.status) {
    case "rate_limited": {
      if (!result.retryAfterSeconds) {
        return tMain("You've rewritten a lot this hour. Try again later.");
      }
      const minutes = Math.max(1, Math.ceil(result.retryAfterSeconds / 60));
      return tMain("You've rewritten a lot this hour. Try again in {minutes} min.", {
        minutes,
      });
    }
    case "too_long":
      return tMain("That's too long to rewrite. Select up to {limit} characters.", {
        limit: DICTATION_TRANSFORM_TEXT_CHARS.toLocaleString("en-US"),
      });
    case "empty":
      return tMain("Select some text to rewrite first.");
    case "signed_out":
      return tMain("Sign in to Collabute to rewrite text.");
    case "unavailable":
      return tMain("Rewriting isn't available right now.");
    case "timeout":
      return tMain("Rewriting took too long. Try again.");
    case "cancelled":
      return tMain("Rewrite cancelled");
    default:
      return tMain("Couldn't rewrite that. Try again.");
  }
}
