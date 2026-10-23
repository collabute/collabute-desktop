import { net } from "electron";
import {
  parseDictationAllowance,
  type DictationAllowance,
} from "../../../shared/dictation-allowance";

const QUOTA_TIMEOUT_MS = 4_000;

function quotaUrl(apiUrl: string, path: string): string {
  return `${apiUrl.replace(/\/$/, "")}/api/ai/dictation-quota${path}`;
}

async function requestAllowance(
  apiUrl: string,
  accessToken: string,
  path: string,
  body?: { transcript: string }
): Promise<DictationAllowance | null> {
  if (!accessToken.trim()) return null;

  try {
    // Chromium's stack reuses the connection; Node's fetch reconnected each time.
    const response = await net.fetch(quotaUrl(apiUrl, path), {
      method: body ? "POST" : "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${accessToken}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(QUOTA_TIMEOUT_MS),
    });
    if (response.status === 404) return null;
    const payload = (await response.json().catch(() => null)) as unknown;
    return parseDictationAllowance(payload);
  } catch {
    return null;
  }
}

export function readDictationAllowance(input: {
  apiUrl: string;
  accessToken: string;
}): Promise<DictationAllowance | null> {
  return requestAllowance(input.apiUrl, input.accessToken, "");
}

export function recordDictationTranscript(input: {
  apiUrl: string;
  accessToken: string;
  transcript: string;
}): Promise<DictationAllowance | null> {
  return requestAllowance(input.apiUrl, input.accessToken, "/record", {
    transcript: input.transcript,
  });
}
