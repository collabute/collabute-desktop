import { net } from "electron";
import {
  parseDictationAllowance,
  type DictationAllowance,
} from "../../../shared/dictation-allowance";

const QUOTA_TIMEOUT_MS = 4_000;

function quotaUrl(apiUrl: string): string {
  return `${apiUrl.replace(/\/$/, "")}/api/ai/dictation-quota`;
}

export async function readDictationAllowance(input: {
  apiUrl: string;
  accessToken: string;
}): Promise<DictationAllowance | null> {
  const { apiUrl, accessToken } = input;
  if (!accessToken.trim()) return null;

  try {
    // Chromium's stack reuses the connection; Node's fetch reconnected each time.
    const response = await net.fetch(quotaUrl(apiUrl), {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      signal: AbortSignal.timeout(QUOTA_TIMEOUT_MS),
    });
    if (response.status === 404) return null;
    const payload = (await response.json().catch(() => null)) as unknown;
    return parseDictationAllowance(payload);
  } catch {
    return null;
  }
}

